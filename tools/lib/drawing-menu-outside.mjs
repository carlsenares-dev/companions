import { loadDesigns } from '../../engine/designs.js';
import { markOf, newMadeId, readDraft, readMade, writeDraft, writeMade } from '../../engine/made-file.js';
import { createMade } from '../../maker/companions.js';
import { createDrafts } from '../../maker/drafts.js';
import { createRuntime } from '../../runtime/index.js';
import { mountSettings } from '../../ui/panel.js';
import { STRINGS as words } from '../../ui/strings.js';
import { createKept } from '../../preview/kept.js';

const designs = await loadDesigns(['bit', 'clawd']);
const ID = newMadeId();
const BLUE = '#3db4f5', RED = '#e5484d';
const art = [
  '........',
  '..BBBB..',
  '..BBBB..',
  '..BBBB..',
  '..BBBB..',
  '........',
  '........',
  '........',
];
const none = { how: 'none' };
const source = {
  plan: 'free', by: 1, kind: 'noLegs', colors: { B: BLUE },
  front: { art, eyes: none, legs: none, arms: none, hanging: none },
  side: { from: 'front' }, picks: {},
};
const named = (name, picture = source) => ({ source: picture, name });
const painted = (index, color = RED) => {
  const rows = [...art], y = Math.floor(index / 8), x = index % 8;
  rows[y] = rows[y].slice(0, x) + 'R' + rows[y].slice(x + 1);
  return { ...source, colors: { ...source.colors, R: color }, front: { ...source.front, art: rows } };
};
const pixels = picture => picture?.front.art.map(row => [...row].map(letter => picture.colors[letter]?.toLowerCase() ?? '.').join(' '));
const sameDrawing = (actual, expected, message) => {
  equal(actual?.name, expected.name, `${message}: name`);
  equal(pixels(actual?.source), pixels(expected.source), `${message}: squares`);
};
function equal(actual, expected, what) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${what}\n  expected ${JSON.stringify(expected)}\n  received ${JSON.stringify(actual)}`);
  }
}
function ok(value, what) { if (!value) throw new Error(what); }
const frame = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
async function until(stays, what) {
  const end = performance.now() + 5000;                          // (a busy machine takes more than a second for some of it)
  do {
    if (stays()) return;
    await frame();
  } while (performance.now() < end);
  throw new Error(`Timed out waiting for ${typeof what === 'function' ? what() : what}`);
}
const refusal = (code, text = words[`made.draft.no.${code}`]) => ({ refused: { code, text } });
const mods = () => Promise.all([
  import('../../ui/drawing.js'), import('../../maker/plans/free.js'),
  import('../../maker/editor/editor.js'), import('../../maker/stage-check.js'),
]);
const gate = () => {
  const { promise, resolve } = Promise.withResolvers();
  return { wait: promise, release: resolve };
};
const label = node => (node.getAttribute('aria-label') || node.textContent.trim() || node.title || '').trim();
const matchesWords = (node, text) => label(node) === text ||
  [...node.children].some(child => child.textContent.trim() === text);
const visible = node => node.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !node.closest('[inert]');
function press(node, what) {
  ok(node && visible(node), `Missing visible control ${what}`);
  node.focus();
  node.click();
}
const keyboard = (node, key) => node.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

// A fresh menu with independent storage. A request can be held before the write or after it, before the reply.
async function withMenu(options, run) {
  const { bare = false, fakeEditor = false, draft = null, companion = null } = options;
  const root = document.createElement('div'), parking = document.createElement('button');
  const listeners = new AbortController();
  parking.textContent = 'Outside the menu';
  Object.assign(root.style, { width: '1040px', height: '782px' });
  document.body.replaceChildren(root, parking);
  const runtime = await createRuntime({
    canvas: document.createElement('canvas'), designs,
    world: { snapshot: () => ({ viewport: { width: 320, height: 200, dpr: 1 }, surfaces: [], occluders: [] }) },
    languages: { preferred: () => ['en'], load: options.loadLanguage ?? (code => fetch(`/i18n/${code}.json`).then(r => r.json())) },
    options: { companions: ['bit'], language: 'en' },
  });
  const disk = createKept({ setOnScreen() {} });
  const files = { made: new Map(), drafts: new Map() };
  const writes = [], held = [], visits = [];
  for (const [kind, store] of [['made', disk], ['drafts', disk.drafts]]) {
    store.subscribe(({ id, text }) => {
      if (text === null) files[kind].delete(id);
      else files[kind].set(id, text);
      writes.push({ kind, id, text });
    });
  }
  const intercept = (store, kind) => ({
    ...store,
    ...Object.fromEntries(['save', 'remove', 'restore'].map(method => [method, async (...args) => {
      const op = `${kind}.${method}`;
      const stop = held.find(stop => !stop.called && stop.op === op);
      if (!stop) return store[method](...args);
      stop.called = true;
      if (!stop.after) await stop.wait;
      if (stop.error) throw stop.error;
      const result = await store[method](...args);
      if (stop.after) await stop.wait;
      return result;
    }])),
  });
  const host = {
    ...intercept(disk, 'made'), drafts: intercept(disk.drafts, 'drafts'),
    async setOnScreen(id, on) { await runtime.setOnScreen(id, on); return runtime.getOptions().companions.includes(id); },
  };
  const [menu, build, openEditor, check] = bare ? [] : (await mods()).map((module, index) =>
    module[['createDrawingMenu', 'build', 'createEditor', 'checkDesign'][index]]);
  const writeCompanion = (id, value) => writeMade({
    design: { ...build(value.source).design, id, name: value.name, group: 'Yours' }, source: value.source,
  });
  const writePicture = (value, was = null) => writeDraft({ ...value, was });
  if (companion) await disk.save(ID, writeCompanion(ID, companion), 0);
  if (draft) await disk.drafts.save(ID, writePicture(draft, companion && markOf(companion.source)), 0);
  const made = createMade({ host, runtime });
  const drafts = bare ? null : createDrafts({ host, made, wait: 0, again: 10000 });
  await Promise.all([made.ready, drafts?.ready]);

  const drawing = bare ? undefined : {
    menu, build, check, drafts: options.drafts?.(drafts) ?? drafts,
    open(place, callbacks) {
      const visit = { place, initial: named(callbacks.name, callbacks.source), changes: [], uses: [], destroyed: false };
      visits.push(visit);
      const onChange = (picture, name) => {
        visit.changes.push(named(name, picture));
        return callbacks.onChange(picture, name);
      };
      const onDone = value => { visit.uses.push(value); return callbacks.onDone(value); };
      const editor = fakeEditor
        ? standIn(place, callbacks, visit, onChange, onDone, build)
        : openEditor(place, { ...callbacks, onChange, onDone });
      return { ...editor, destroy() { visit.destroyed = true; editor.destroy(); } };
    },
  };
  const mount = () => mountSettings({ root, runtime, made, ...(drawing && { drawing }) });
  let panel = mount();
  const at = key => [...root.querySelectorAll(`[data-focus="${CSS.escape(key)}"]`)].find(visible);
  const by = text => [...root.querySelectorAll('button, [role="button"], [role="switch"]')]
    .find(node => visible(node) && matchesWords(node, text));
  const count = text => [...root.querySelectorAll('*')].filter(node =>
    visible(node) && [...node.childNodes].some(child => child.nodeType === Node.TEXT_NODE && child.textContent.includes(text))
      && node.getBoundingClientRect().height > 1).length;
  const title = () => [...root.querySelectorAll('h1')].filter(visible).map(node => node.textContent);
  const current = () => visits.at(-1);
  const saved = (id = ID) => {
    if (!files.drafts.has(id)) return null;
    const value = readDraft(files.drafts.get(id));
    return { ...value, name: value.name ?? finished(id)?.name ?? null };
  };
  const finished = (id = ID) => {
    if (!files.made.has(id)) return null;
    const value = readMade(files.made.get(id), { id, source: true });
    return named(value.design?.name, value.source);
  };
  const m = {
    get panel() { return panel; },
    root, runtime, disk, drafts, files, writes, visits, current, saved, finished, at, by, count, title,
    park() {
      parking.focus();
      const moves = [];
      document.addEventListener('focusin', event => moves.push(label(event.target)), { signal: listeners.signal });
      return what => {
        equal(document.activeElement === parking, true, `${what} leaves focus alone`);
        equal(moves, [], `${what} never moves focus even briefly`);
      };
    },
    reopen() { panel.destroy(); panel = mount(); },
    click(key) { press(at(key), key); },
    say(text) { press(by(text), text); },
    hold(op, setup) {
      const stop = { ...gate(), op, ...setup };
      held.push(stop);
      return stop;
    },
    async start(key = 'made:color') {
      const n = visits.length;
      if (!at(key) && (key === 'made:color' || key.startsWith('continue:'))) panel.openMake();
      await until(() => at(key), key);
      m.click(key);
      await until(() => visits.length > n, 'editor');
      return current();
    },
    async waitFor(value, what = 'draft', id = ID) {
      await until(() => JSON.stringify(pixels(saved(id)?.source)) === JSON.stringify(pixels(value.source)) &&
        saved(id)?.name === value.name, () => `${what}: expected ${value.name} ${pixels(value.source)}; found ${saved(id)?.name} ${pixels(saved(id)?.source)}; drafts ${[...files.drafts.keys()]}`);
      sameDrawing(saved(id), value, what);
    },
    async editElsewhere(id, value) {
      const { files } = await disk.list();
      return disk.save(id, writeCompanion(id, value), files.find(file => file.id === id)?.rev ?? 0);
    },
    async draftElsewhere(id, value, was = null) {
      const { files } = await disk.drafts.list();
      return disk.drafts.save(id, writePicture(value, was), files.find(file => file.id === id)?.rev ?? 0);
    },
  };
  try { await run(m); }
  finally {
    listeners.abort();
    for (const stop of held) stop.release();
    panel.destroy();
    drafts?.stop();
    await runtime.destroy();
    document.body.replaceChildren();
  }
}

function drawOn(m, color = BLUE) {
  const grid = m.root.querySelector('.ed-paper');
  ok(grid && visible(grid), 'visible grid');
  const mirror = m.at('tool:mirror');
  if (mirror?.getAttribute('aria-pressed') === 'true') mirror.click();
  const choice = m.root.querySelector(`[data-color="${color}"]`);
  if (choice && !choice.classList.contains('on')) choice.click();
  grid.focus();
  return (type, x, y = 0) => {
    const rect = grid.getBoundingClientRect();
    grid.dispatchEvent(new PointerEvent(`pointer${type}`, {
      pointerId: 1, pointerType: 'mouse', isPrimary: true, bubbles: true, cancelable: true,
      clientX: rect.left + rect.width * (x + 0.5) / 8, clientY: rect.top + rect.height * (y + 0.5) / 8,
      button: type === 'move' ? -1 : 0, buttons: type === 'up' ? 0 : 1,
    }));
  };
}

function withBlue(...squares) {
  const rows = [...art];
  for (const [x, y = 0] of squares) rows[y] = rows[y].slice(0, x) + 'B' + rows[y].slice(x + 1);
  return { ...source, front: { ...source.front, art: rows } };
}

async function importSkin(m) {
  const [{ encodePng }, { TEST_SKINS }] = await Promise.all([
    import('../../maker/skin/index.js'), import('../skin/test-skins.mjs'),
  ]);
  const data = new DataTransfer();
  data.items.add(new File([await encodePng(TEST_SKINS.gardener.draw())], 'Visitor.png', { type: 'image/png' }));
  const event = new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data });
  m.root.querySelector('.ed-paper').dispatchEvent(event);
  ok(event.defaultPrevented, 'the menu handles the dropped file');
}

const waysOut = {
  Back: m => m.click('back'),
  Escape: () => keyboard(document.activeElement, 'Escape'),
  list: async m => {
    m.click('back');
    const toList = () => m.by(words.allCompanions) ?? m.by(words.companions) ?? m.by(words['editor.back']);
    await until(() => m.at('roster:clawd') || toList(), () =>
      `list reachable after Back; buttons ${[...m.root.querySelectorAll('button')].filter(visible).slice(0, 20).map(label).join(' | ')}`);
    if (!m.at('roster:clawd')) press(toList(), 'return to the companion list');
    await until(() => m.at('roster:clawd'), 'Clawd in the companion list');
    m.click('roster:clawd');
    await until(() => m.title().includes('Clawd'), 'list opens Clawd');
  },
  'App settings': m => m.panel.openApp(),
  'skin drop': importSkin,
  'host chooses a companion': m => m.panel.choose('clawd'),
  hide: m => m.panel.hide(),
};

const newDraft = named('Moss');
const hasFile = (m, id = ID) => m.files.drafts.has(id);
const keptWord = words['editor.kept'];
const keepError = refusal('write-failed');
const activeUse = node => node && !node.disabled && node.getAttribute('aria-disabled') !== 'true';

function standIn(place, callbacks, visit, onChange, onDone, build) {
  const grid = document.createElement('button');
  grid.textContent = 'Test grid';
  place.append(grid);
  let value = visit.initial, held = false;
  function end() {
    if (held) { held = false; onChange(value.source, value.name); }
    return value;
  }
  visit.color = (next, pointerDown = false) => {
    if (visit.destroyed) return;
    value = next;
    held = pointerDown;
    if (!held) return onChange(value.source, value.name);
  };
  visit.use = () => {
    const now = end();
    return onDone({ ...now, design: build(now.source).design });
  };
  visit.back = callbacks.onBack;
  visit.grid = grid;
  visit.answers = [];
  return {
    now: end, kept: answer => visit.answers.push(answer), focus: () => grid.focus(),
    destroy() { end(); grid.remove(); },
  };
}

export const cases = {
  async 'without drawing the skin-only menu still works'() {
    await withMenu({ bare: true }, async m => {
      equal(m.title(), ['Bit'], 'starting page');
      m.click('roster:clawd');
      await until(() => m.title().includes('Clawd'), 'Clawd');
      m.panel.openMake();
      await until(() => m.by(words['made.choose']), 'skin chooser');
      equal(m.count(words['made.drop']), 1, 'skin drop instructions');
      equal(m.at('made:color'), undefined, 'color control');
      equal(m.count(words['made.unfinished']), 0, 'unfinished labels');
    });
  },
};
for (const [way, leave] of Object.entries(waysOut)) {
  cases[`${way === 'Escape' ? 'finished stroke' : 'held stroke'} → ${way} while an earlier save is waiting`] = async () => {
    await withMenu({ draft: newDraft }, async m => {
      if (way === 'list') {
        m.root.style.width = '420px';
        await frame();
      }
      const first = m.hold('drafts.save');
      const visit = await m.start(`continue:${ID}`);
      const stroke = drawOn(m);
      stroke('down', 0); stroke('up', 0);
      await until(() => first.called, 'first save on the wire');
      stroke('down', 1); stroke('move', 2);
      equal(visit.changes.length, 1, 'last stroke still held');
      // When a stroke is held, Escape is the editor’s explicit cancel action.
      if (way === 'Escape') stroke('up', 2);
      await leave(m);
      await until(() => visit.destroyed, 'editor closes');
      first.release();
      const last = named('Moss', withBlue([0], [1], [2]));
      await m.waitFor(last);
      if (way === 'skin drop') await until(() => m.title().includes('Visitor'), 'imported skin page');
      if (way === 'hide') { m.panel.show(); await frame(); equal(m.current().destroyed, true, 'show returns to the menu'); }
      const reopened = await m.start(`continue:${ID}`);
      sameDrawing(reopened.initial, last, 'Continue opens what was on the grid');
    });
  };
}

Object.assign(cases, {
  async 'start empty, color, and find the unfinished one by name'() {
    await withMenu({}, async m => {
      const visit = await m.start();
      equal(m.files.drafts.size, 0, 'an untouched choice is not unfinished');
      for (const key of ['start:noLegs', 'start:size:16', 'start:empty']) {
        await until(() => m.at(key), key);
        m.click(key);
      }
      const grid = m.root.querySelector('.ed-paper');
      ok(grid, 'empty grid opens');
      equal(m.files.drafts.size, 0, 'empty grid is not unfinished');
      const field = m.root.querySelector('input[aria-label="Name"]');
      ok(field, 'name field');
      field.value = 'Little Leaf';
      field.dispatchEvent(new Event('input', { bubbles: true }));
      const rect = grid.getBoundingClientRect(), point = { clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2,
        pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, bubbles: true, cancelable: true };
      grid.dispatchEvent(new PointerEvent('pointerdown', { ...point, buttons: 1 }));
      grid.dispatchEvent(new PointerEvent('pointerup', point));
      m.click('back');
      await until(() => m.files.drafts.size === 1, 'first draft');
      const [id] = m.files.drafts.keys();
      equal(m.saved(id).name, 'Little Leaf', 'the name was kept');
      ok(m.count(words['made.unfinished']) && m.at(`roster:${id}`), 'unfinished in the roster');
      equal(m.runtime.getOptions().companions, ['bit'], 'draft does not count as a companion');
      const search = m.root.querySelector('input[type="search"]');
      ok(search, 'list search');
      search.value = 'Little Leaf';
      search.dispatchEvent(new Event('input', { bubbles: true }));
      await frame();
      ok(m.at(`roster:${id}`) && !m.at('roster:bit'), 'search finds the draft by its name');
      m.click(`roster:${id}`);
      await until(() => m.current() !== visit, 'open from the filtered roster');
      sameDrawing(m.current().initial, m.saved(id), 'roster opens the saved draft');
    });
  },

  async 'redraw and a language change leave the open editor and its focus alone'() {
    const de = { 'menu.editor.back': 'Zurück zum Menü', 'menu.find': 'Begleiter suchen' };
    await withMenu({ draft: newDraft, loadLanguage: async code => code === 'de' ? de : {} }, async m => {
      const visit = await m.start(`continue:${ID}`);
      const back = m.at('back'), grid = document.activeElement;
      ok(visit.place.contains(grid) && grid !== document.body, 'opening focuses the grid');
      const changes = [];
      const observer = new MutationObserver(records => changes.push(...records));
      observer.observe(m.root, { childList: true, subtree: true });
      try {
        m.panel.refresh();
        await frame();
        m.runtime.setOptions({ language: 'de' });
        await until(() => m.root.querySelector('input[type="search"]')?.placeholder === de['menu.find'], 'menu changes language');
        equal(m.at('back') === back && back.textContent === words['editor.back'], true, 'Back is still in the open editor language');
        equal(m.visits.length, 1, 'editor only opened once');
        equal(document.activeElement === grid, true, 'grid still focused');
        ok(!changes.some(record => [...record.removedNodes].some(node => node.contains(visit.place) || node.contains(back))),
          'redraw never detaches the editor');
        back.click();
        await until(() => visit.destroyed, 'Back closes editor');
        await m.start(`continue:${ID}`);
        equal(m.at('back').textContent.trim(), de['menu.editor.back'], 'reopened editor uses the new language');
      } finally { observer.disconnect(); }
    });
  },

  async 'Use it twice; the press keeps its picture and name while coloring continues'() {
    await withMenu({ draft: newDraft }, async m => {
      const visit = await m.start(`continue:${ID}`);
      const stroke = drawOn(m);
      stroke('down', 0); stroke('up', 0);
      await m.waitFor(named('Moss', withBlue([0])), 'first stroke');
      const use = m.hold('made.save');
      await until(() => activeUse(m.at('use')), 'Use it enabled');
      const button = m.at('use');
      button.click(); button.click();
      await until(() => use.called, 'companion save on the wire');
      const busy = m.at('use');
      ok(!activeUse(busy) || busy.getAttribute('aria-busy') === 'true',
        `Use it stays busy: ${busy?.outerHTML}`);
      const field = m.root.querySelector('input[aria-label="Name"]');
      ok(field, 'name field');
      field.focus(); field.value = 'Moss Again';
      field.dispatchEvent(new Event('input', { bubbles: true }));
      stroke('down', 1); stroke('up', 1);
      button.click();
      use.release();
      const later = named('Moss Again', withBlue([0], [1]));
      await m.waitFor(later, 'post-press changes');
      equal(m.files.made.size, 1, 'one companion');
      equal(visit.uses.length, 1, 'one use handed to the menu');
      sameDrawing(m.finished(), named('Moss', withBlue([0])), 'companion at the moment of Use it');
      ok(!visit.destroyed, 'the editor stays open with the later changes');
      await until(() => m.count(words['made.sinceOn']), 'on-screen message with later changes');
      m.click('back');
      await until(() => m.count(words['made.unfinishedChanges']) && m.title().includes('Moss'), 'Back opens its companion page');
      equal(m.at('hero:onScreen')?.getAttribute('aria-checked'), 'true', 'switch agrees with screen');
      ok(m.runtime.getOptions().companions.includes(ID), 'companion is on screen');
    });
  },

  async 'rapid Use it with a held stroke opens one companion page'() {
    await withMenu({ draft: newDraft }, async m => {
      const visit = await m.start(`continue:${ID}`);
      const use = m.hold('made.save');
      await until(() => activeUse(m.at('use')), 'Use it enabled');
      const button = m.at('use');
      drawOn(m)('down', 0);
      button.click(); button.click();
      await until(() => use.called, 'first use');
      use.release();
      await until(() => m.title().includes('Moss'), () => `companion page; files ${m.files.made.size}, editor open ${!visit.destroyed}, since notice ${m.count(words['made.sinceOn'])}`);
      equal(visit.uses.length, 1, 'one Use it handed to the menu');
      equal(m.writes.filter(w => w.kind === 'made' && w.text).length, 1, 'one companion write');
      equal(m.files.made.size, 1, 'one companion');
      sameDrawing(m.finished(), named('Moss', withBlue([0])), 'held square was part of the press');
      equal(m.count(words['made.unfinishedChanges']), 0, 'no unfinished changes when nothing followed the press');
    });
  },

  async 'a late opening cannot take over a page or focus'() {
    for (const answers of [true, false]) {
      const reply = gate();
      let requested = false;
      await withMenu({ draft: newDraft, fakeEditor: true, drafts: drafts => ({
        ...drafts, async open(id) { requested = true; await reply.wait; return drafts.open(id); },
      }) }, async m => {
        m.panel.openMake();
        await until(() => m.at(`continue:${ID}`), 'Continue');
        m.click(`continue:${ID}`);
        await until(() => requested, 'Continue asks for the draft');
        m.panel.choose('clawd');
        await until(() => m.title().includes('Clawd'), 'Clawd');
        const stillFocused = m.park();
        if (answers) reply.release();
        await frame();
        equal(m.visits.length, 0, 'late Continue does not open the editor');
        equal(m.title(), ['Clawd'], 'late Continue does not open another page');
        stillFocused('late Continue');
      });
    }
  },

  async 'close and quit port finishes a held stroke, waits for Use it, and saves again'() {
    await withMenu({ draft: newDraft }, async m => {
      await m.start(`continue:${ID}`);
      const use = m.hold('made.save');
      await until(() => activeUse(m.at('use')), 'Use it enabled');
      m.click('use');
      await until(() => use.called, 'companion save on the wire');
      const stroke = drawOn(m);
      stroke('down', 0);
      let done = false;
      const finishing = m.panel.finish().then(() => { done = true; });
      m.panel.lock(true);
      await frame();
      const waited = !done;
      // Even if captured input arrives after the close has started, nothing more can be colored.
      stroke('move', 1); stroke('up', 1);
      use.release();
      await until(() => done, 'finish resolves after Use it');
      await finishing;
      equal(waited, true, 'finish waits for Use it');
      sameDrawing(m.finished(), newDraft, 'companion at the press');
      sameDrawing(m.saved(), named('Moss', withBlue([0])), 'flush after Use it has only the last stroke before close');
      equal(m.panel.unsaved(), false, 'nothing still to flush');
      m.reopen();
      m.panel.choose(ID);
      const reopened = await m.start(`continue:${ID}`);
      sameDrawing(reopened.initial, named('Moss', withBlue([0])), 'the reopened menu resumes the unfinished drawing');
    });
  },
});

for (const [way, leave] of Object.entries(waysOut)) {
  cases[`late Use it after ${way} keeps the stroke, page and focus`] = async () => {
    await withMenu({ draft: newDraft }, async m => {
      if (way === 'list') {
        m.root.style.width = '420px';
        await frame();
      }
      const visit = await m.start(`continue:${ID}`);
      const use = m.hold('made.save');
      await until(() => activeUse(m.at('use')), 'Use it enabled');
      m.click('use');
      await until(() => use.called, 'companion save on the wire');
      const stroke = drawOn(m);
      stroke('down', 0);
      if (way === 'Escape') stroke('up', 0);
      await leave(m);
      await until(() => visit.destroyed, 'editor closes');
      if (way === 'skin drop') await until(() => m.title().includes('Visitor'), 'imported skin page');
      await frame();
      const page = m.title();
      const stillFocused = m.park();
      use.release();
      await m.waitFor(named('Moss', withBlue([0])), 'last stroke after late Use it');
      await frame();
      sameDrawing(m.finished(), newDraft, 'Use it at the press');
      equal(m.title(), page, 'late Use it leaves the page alone');
      stillFocused('late Use it');
    });
  };
}

Object.assign(cases, {
  async 'Draft kept follows a confirmed save; a refusal is shown once and then clears'() {
    await withMenu({ draft: newDraft }, async m => {
      await m.start(`continue:${ID}`);
      const pause = m.hold('drafts.save', { after: true });
      const stroke = drawOn(m);
      stroke('down', 0); stroke('up', 0);
      await until(() => pause.called, 'save waits for a reply');
      equal(m.count(keptWord), 0, 'pending save cannot say Draft kept');
      pause.release();
      await until(() => m.count(keptWord) === 1, () => `confirmed Draft kept; visible count ${m.count(keptWord)}; title ${m.title()}`);
      const fail = m.hold('drafts.save', { error: { code: 'write-failed' } });
      stroke('down', 1); stroke('up', 1);
      await until(() => fail.called, 'second save');
      fail.release();
      await until(() => m.count(keepError.refused.text), 'refusal in the editor');
      await frame();
      equal(m.count(keptWord), 0, 'a refusal cannot say Draft kept');
      equal(m.count(keepError.refused.text), 1, 'one visible refusal');
      equal(m.current().destroyed, false, 'the refusal is visible while still coloring');
      sameDrawing(m.saved(), named('Moss', withBlue([0])), 'last confirmed draft');
      stroke('down', 2); stroke('up', 2);
      await m.waitFor(named('Moss', withBlue([0], [1], [2])));
      await until(() => m.count(keptWord) === 1, 'successful retry');
      equal(m.count(keepError.refused.text), 0, 'the refusal clears');
    });
  },

  async 'a late refusal appears once beside the new page and clears on recovery'() {
    await withMenu({ draft: newDraft }, async m => {
      await m.start(`continue:${ID}`);
      const fail = m.hold('drafts.save', { error: { code: 'write-failed' } });
      const stroke = drawOn(m);
      stroke('down', 0); stroke('up', 0);
      await until(() => fail.called, 'held write');
      m.panel.choose('clawd');
      await until(() => m.title().includes('Clawd'), 'Clawd');
      const stillFocused = m.park();
      fail.release();
      await until(() => m.count(keepError.refused.text), 'refusal on the page the person reached');
      await frame();
      equal(m.count(keepError.refused.text), 1, 'one visible refusal');
      stillFocused('refusal');
      await m.drafts.flush();
      await m.waitFor(named('Moss', withBlue([0])));
      await until(() => m.count(keepError.refused.text) === 0, 'recovery clears notice');
      equal(m.title(), ['Clawd'], 'recovery leaves the page alone');
    });
  },

  async 'a refused Use it keeps the editor open and succeeds on the next press'() {
    await withMenu({ draft: newDraft }, async m => {
      const visit = await m.start(`continue:${ID}`);
      const no = m.hold('made.save', { error: { code: 'write-failed', message: 'Save refused' } });
      await until(() => activeUse(m.at('use')), 'Use it enabled');
      m.click('use');
      await until(() => no.called, 'first save request');
      no.release();
      const refused = [words['made.draft.no.write-failed'], words['made.draft.use.not-shown'], words['made.draft.no.not-saved'], words['made.no.write-failed']].filter(Boolean);
      const failures = () => refused.reduce((sum, text) => sum + m.count(text), 0);
      await until(() => failures(), () => `Use it refusal; words ${visit.place.innerText}`);
      equal(failures(), 1, 'one visible refusal');
      equal(visit.destroyed, false, 'still in the editor');
      equal(m.files.made.size, 0, 'no companion');
      sameDrawing(m.saved(), newDraft, 'draft is still there');
      await until(() => activeUse(m.at('use')), 'Use it available again');
      m.click('use');
      await until(() => m.title().includes('Moss'), () => `companion page after retry; files ${m.files.made.size}; words ${visit.place.innerText}`);
      equal(failures(), 0, 'refusal is gone');
      equal(m.files.made.size, 1, 'one companion after retry');
    });
  },

  async 'an empty or discarded answer does not say Draft kept'() {
    let became = 'empty', calls = 0;
    await withMenu({ draft: newDraft, drafts: drafts => ({
      ...drafts, async keep(id) { calls++; return { id, became }; },
    }) }, async m => {
      await m.start(`continue:${ID}`);
      const stroke = drawOn(m);
      for (const [x, answer] of ['empty', 'discarded'].entries()) {
        became = answer;
        stroke('down', x); stroke('up', x);
        await until(() => calls > x, `${answer} reached the editor`);
        await frame();
        equal(m.count(keptWord), 0, `no confirmation for ${answer}`);
      }
    });
  },

  async 'Discard on Make your own and Undo restore the exact draft'() {
    await withMenu({ draft: named('Moss in red', painted(0)) }, async m => {
      m.panel.openMake();
      await until(() => m.at(`discard:${ID}`), 'Discard');
      const before = m.files.drafts.get(ID);
      m.click(`discard:${ID}`);
      await until(() => !hasFile(m) && m.at(`undo:draft:${ID}`), 'Undo');
      await until(() => !m.at(`roster:${ID}`) && !m.at(`continue:${ID}`), 'the draft leaves the roster and Make your own');
      m.click(`undo:draft:${ID}`);
      await until(() => hasFile(m) && m.at(`continue:${ID}`), 'restored draft');
      equal(m.files.drafts.get(ID), before, 'identical file after Undo');
      const visit = await m.start(`continue:${ID}`);
      sameDrawing(visit.initial, named('Moss in red', painted(0)), 'restored drawing opens');
      equal(m.at(`undo:draft:${ID}`), undefined, 'no lingering Undo after reopen');
    });
  },

  async 'Discard on a companion page removes only unfinished changes; failed Undo says why'() {
    await withMenu({ companion: newDraft, draft: named('Moss Changed', painted(0)) }, async m => {
      m.panel.choose(ID);
      await until(() => m.at(`discard:${ID}`), 'Discard on the companion page');
      ok(m.count(words['made.unfinishedChanges']), 'unfinished changes are marked');
      m.click(`discard:${ID}`);
      await until(() => m.at(`undo:draft:${ID}`), 'Undo');
      sameDrawing(m.finished(), newDraft, 'companion after Discard');
      equal(m.count(words['made.unfinishedChanges']), 0, 'unfinished changes label removed');
      equal(hasFile(m), false, 'no active draft before Undo');
      const stop = m.hold('drafts.restore', { error: { code: 'write-failed' } });
      m.click(`undo:draft:${ID}`);
      await until(() => stop.called, 'restore request');
      stop.release();
      await until(() => m.count(keepError.refused.text) || m.count(words['made.draft.notBack']), 'Undo failure is visible');
      equal(hasFile(m), false, 'no draft returned');
      sameDrawing(m.finished(), newDraft, 'companion after failed Undo');
    });
  },

  async 'a repeated conflict answer shows one message and keeps working under the returned id'() {
    await withMenu({ draft: newDraft, fakeEditor: true, drafts: drafts => ({
      ...drafts,
      on(listener) {
        return drafts.on((id, answer) => {
          listener(id, answer);
          if (answer?.became === 'as-new') listener(id, answer);
        });
      },
    }) }, async m => {
      const visit = await m.start(`continue:${ID}`);
      const replacement = named('Other window', painted(7));
      await m.draftElsewhere(ID, replacement);
      const first = named('My copy', painted(0));
      await visit.color(first);
      const id = [...m.files.drafts.keys()].find(id => id !== ID);
      ok(id, 'the conflict produces a separate draft');
      await until(() => m.count(words['made.draft.keptAsNew']), 'conflict message');
      equal(m.count(words['made.draft.keptAsNew']), 1, 'one conflict message');
      const second = named('My copy edited', painted(1));
      await visit.color(second);
      await m.waitFor(second, 'next stroke under the returned id', id);
      sameDrawing(m.saved(), replacement, 'the other window’s draft');
      equal(m.files.drafts.size, 2, 'no extra copies on a repeated answer');
      equal(m.visits.length, 1, 'keeps the editor mounted');
    });
  },

  async 'a draft identical to its companion does not say Unfinished changes'() {
    await withMenu({ companion: newDraft, draft: named(null) }, async m => {
      m.panel.choose(ID);
      await until(() => m.at('made:edit'), 'Edit on the companion page');
      equal(m.count(words['made.unfinishedChanges']), 0, 'there are no unfinished changes');
      equal(m.at(`continue:${ID}`), undefined, 'no unfinished changes to continue');
    });
  },

  async 'the On screen switch follows an external change while the companion stays saved'() {
    await withMenu({ companion: newDraft }, async m => {
      m.panel.choose(ID);
      await until(() => m.at('hero:onScreen'), 'On screen switch');
      for (const on of [false, true, false]) {
        await m.runtime.setOnScreen(ID, on);
        await until(() => m.at('hero:onScreen')?.getAttribute('aria-checked') === String(on), `switch reads ${on}`);
        equal(m.runtime.getOptions().companions.includes(ID), on, 'screen state');
        sameDrawing(m.finished(), newDraft, 'on-screen change leaves file alone');
      }
    });
  },
});

for (const other of ['change draft', 'discard draft', 'use draft', 'change companion', 'delete companion']) {
  cases[`another window can ${other} without overwriting this editor’s work`] = async () => {
    const base = other.endsWith('companion') ? newDraft : null;
    const remote = named('Other window', painted(7)), mine = named('This window', painted(0));
    await withMenu({ draft: base ? null : newDraft, companion: base, fakeEditor: true }, async m => {
      if (base) {
        m.panel.choose(ID);
        await until(() => m.at('made:edit'), 'Edit');
      }
      const visit = await m.start(base ? 'made:edit' : `continue:${ID}`);
      switch (other) {
        case 'change draft': await m.draftElsewhere(ID, remote); break;
        case 'discard draft': await m.disk.drafts.remove(ID); break;
        case 'use draft': await m.editElsewhere(ID, remote); await m.disk.drafts.remove(ID); break;
        case 'change companion': await m.editElsewhere(ID, remote); break;
        case 'delete companion': await m.disk.remove(ID, (await m.disk.list()).files.find(file => file.id === ID).rev); break;
      }
      await frame();
      equal(visit.destroyed, false, 'the visit survives the other window');
      const before = [m.files.made.get(ID), m.files.drafts.get(ID)];
      await visit.color(mine);
      await visit.use();
      await until(() => [...m.files.made.keys()].some(id => m.finished(id)?.name === mine.name), 'work is used');
      const id = [...m.files.made.keys()].find(id => m.finished(id)?.name === mine.name);
      ok(id !== ID, 'own drawing has its own id');
      sameDrawing(m.finished(id), mine, 'own work');
      equal([m.files.made.get(ID), m.files.drafts.get(ID)], before, 'other window’s work and deletions survive');
      equal(m.visits.length, 1, 'conflict never remounts this editor');
    });
  };
}

// The model keeps only what the person has colored, what is in storage, and the press's
// snapshot. It gets no answers from the application when calculating the expected files.
async function order(m, choose, log) {
  let draft = newDraft, made = null, undo = null, on = false;
  let visit = null, grid = null, pending = null, later = false, drawingHeld = false;
  let number = 0, hidden = false, dirty = false;
  const unfinished = () => draft && (!made || draft.name !== made.name ||
    JSON.stringify(pixels(draft.source)) !== JSON.stringify(pixels(made.source)));
  function color(hold) {
    grid = named(`Color ${++number}`, painted(choose(8), choose(2) ? RED : '#4caf50'));
    drawingHeld = hold;
    dirty = true;
    const saved = visit.color(grid, hold);
    if (pending) later = true;
    else if (!hold) draft = grid;
    return saved;
  }
  async function leave(hide) {
    if (!pending && dirty) draft = grid;
    if (hide) { hidden = true; m.panel.hide(); }
    else m.panel.choose('clawd');
    await until(() => visit.destroyed, 'leave editor');
    visit = null;
    drawingHeld = false;
  }
  async function useAnswer() {
    const { stop, answer, press, refused } = pending;
    stop.release();
    await answer;
    if (!refused) {
      if (!made) on = true;
      made = press;
      draft = later ? grid : null;
      if (!later) visit = null;
      dirty = later;
      drawingHeld = false;
    } else if (!drawingHeld || !visit) {
      draft = grid;
    }
    pending = null;
  }
  async function check() {
    if (pending || drawingHeld) return;
    if (unfinished()) await m.waitFor(draft, 'model draft');
    else if (draft && m.saved()) sameDrawing(m.saved(), made, 'a redundant draft matches its companion');
    else equal(m.saved(), null, 'model has no unfinished draft');
    if (made) sameDrawing(m.finished(), made, 'model companion');
    else equal(m.finished(), null, 'model has no companion');
    equal(m.files.made.size, made ? 1 : 0, 'model companion count');
    equal(m.runtime.getOptions().companions.includes(ID), on, 'model screen');
  }
  for (let step = 0; step < 16; step++) {
    const actions = new Map();
    if (pending) {
      actions.set('reply to Use it', useAnswer);
      if (visit) {
        actions.set('color after the press', () => color(false));
        actions.set('leave before reply', () => leave(false));
        actions.set('hold a stroke after the press', () => color(true));
      }
    } else if (visit) {
      actions.set('color', () => color(false));
      actions.set('hold a stroke', () => color(true));
      actions.set('leave', () => leave(false));
      actions.set('hide', () => leave(true));
      for (const refused of [false, true]) actions.set(refused ? 'Use it, lose the write' : 'Use it', async () => {
        const stop = m.hold('made.save', refused ? { error: { code: 'write-failed' } } : {});
        const press = grid, answer = visit.use();
        draft = grid;  // A refused Use it still keeps the work as a draft.
        drawingHeld = false;
        later = false;
        pending = { press, stop, answer, refused };
        await until(() => stop.called, 'Use it in progress');
      });
    } else if (hidden) {
      actions.set('show', () => { hidden = false; m.panel.show(); });
    } else {
      if (draft || made) actions.set('open', async () => {
        if (made) m.panel.choose(ID); else m.panel.openMake();
        visit = await m.start(unfinished() ? `continue:${ID}` : 'made:edit');
        grid = draft ?? made;
        dirty = false;
        sameDrawing(visit.initial, grid, 'model editor starts with the latest work');
        undo = null;
      });
      if (unfinished()) actions.set('discard', async () => {
        if (made) m.panel.choose(ID); else m.panel.openMake();
        await until(() => m.at(`discard:${ID}`), 'Discard');
        m.click(`discard:${ID}`);
        await until(() => m.at(`undo:draft:${ID}`), 'Undo');
        undo = draft;
        draft = null;
      });
      if (undo) actions.set('undo', async () => {
        m.click(`undo:draft:${ID}`);
        draft = undo;
        undo = null;
      });
      if (made) actions.set('screen changes elsewhere', async () => {
        on = !on;
        await m.runtime.setOnScreen(ID, on);
      });
    }
    const [label, act] = [...actions][choose(actions.size)];
    log.push(label);
    // Keep requests made while Use it is blocked may themselves wait for Use it.
    if (label === 'color after the press') act();
    else await act();
    await check();
  }
  if (pending) { log.push('reply to outstanding Use it'); await useAnswer(); }
  if (visit) { log.push('leave outstanding editor'); await leave(false); }
  await check();
}

export async function play(runs, first) {
  const { randomFrom, seedOf } = await import('../../preview/gallery/random.js');
  const failures = [];
  for (let seed = first; seed < first + runs; seed++) {
    const random = randomFrom(seedOf(String(seed))), log = [];
    try {
      await withMenu({ draft: newDraft, fakeEditor: true }, m => order(m, size => Math.floor(random() * size), log));
    } catch (error) {
      failures.push(`Seed ${seed}: ${log.join(' → ')}
${error.message}`);
      if (failures.length === 4) break;
    }
  }
  if (failures.length) throw new Error(failures.join('\n\n'));
}
