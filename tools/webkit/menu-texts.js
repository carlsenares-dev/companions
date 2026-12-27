// Runs inside the app's settings window (tools/check-menu.mjs, settings.js): in every language, at the window's
// smallest size and its usual one, with scroll bars that take room and without, goes through what the menu can show
// and looks at every text there. Is it cut off, does it stick out of its card or lie over something else, does a title
// or a button take more lines than it has, is it a text at all, and in this language. What it looks at is drawn by the
// page itself.
// Returns a JSON list of { what, saw, ok }.
const { one, all, frames, focusOn, words, press, size, bars, speak, onScreen, openPage } = window.steps;
const { LANGUAGES, addTexts } = await import('/engine/i18n.js'), { STRINGS, t } = await import('/ui/strings.js');
const { colorGroups } = await import('/ui/colorgroups.js'), { choicesOf } = await import('/engine/skins.js');
const { encodePng } = await import('/maker/skin/index.js'), { TEST_SKINS } = await import('/tools/skin/test-skins.mjs');
const { openColoring } = await import('/maker/coloring.js'), { newMadeId } = await import('/engine/made-file.js'), { emptySource, paint } = await import('/maker/source.js'), { build } = await import('/maker/plans/free.js');
const { APPS, hasIcon, iconOf } = await import('/tools/webkit/made-up-apps.js'), { createMarker } = await import('/maker/app-icon/marked.js');
const SMALLEST = [760, 520], USUAL = [1040, 744];               // desktop/src-tauri/src/panel.rs
// Each differs from the one before in one thing, and so does the way back.
const WAYS = [[SMALLEST, true], [SMALLEST, false], [USUAL, false], [USUAL, true]].map(([size, bars]) => ({ size, bars }));
const { config, made } = window.__companions, app = window.app, companions = runtime.inspect.all;
const results = [];
const check = (what, saw, ok) => results.push({ what, saw: String(saw), ok: Boolean(ok) });
// A deliberately refused command has exactly one diagnostic. Leave every other error for the page check.
function expectRefusal(code) {
  const at = app.errors.length;
  return () => {
    if (app.errors[at] !== code) throw new Error(`expected ${code}, got ${app.errors[at]}`);
    app.errors.splice(at, 1);
  };
}
const wait = ms => new Promise(done => setTimeout(done, ms));
async function until(done, what, most = 8000) {
  for (const start = performance.now(); performance.now() - start < most; await wait(10)) if (done()) { await frames(); return; }
  throw new Error(`${what} didn't happen`);
}

// ---------- the languages' texts ----------
const plain = text => text.replace(/\u00AD/g, '').replace(/\s+/g, ' ').trim();   // (names have soft hyphens)
const flat = table => Object.entries(table).flatMap(([key, text]) => (typeof text === 'object' ? Object.values(text) : [text]).map(form => [key, plain(form)]));
const tableOf = async path => flat(await (await fetch(path)).json());
const ENGLISH = await tableOf('/i18n/source/en.json');
// Which key a text comes from, also one with names and numbers filled in.
const formOf = (text, ends = '$') => new RegExp(`${ends && '^'}${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{\w+\\\}/g, '.+')}${ends}`, 'u');
function keysIn(texts) {
  const same = new Map(), filled = [];
  for (const [key, text] of texts) if (/\{\w+\}/.test(text)) filled.push([key, formOf(text)]); else if (!same.has(text)) same.set(text, key);
  return text => same.get(text) ?? filled.find(([, form]) => form.test(text))?.[0] ?? null;
}
// The longest names a person can give (engine/made-file.js: 24 characters), each one word of wide letters.
const LONGEST = { ru: 'Щ'.repeat(24), ja: 'ウルトラスーパーハイパーデラックスロボットマスタ' }, longest = () => LONGEST[code] ?? 'W'.repeat(24);
// The same in every language: names, also of files.
const NAMES = new Set([...Object.values(LANGUAGES), 'W'.repeat(24), 'Nova', 'Zuzu', 'Luma', 'Notes', 'Firefox', 'Discord', ...APPS.map(({ name }) => name)]), isName = text => NAMES.has(text) || /^[^.]+\.(png|json|app)$/.test(text);
const KEYS = new Set(ENGLISH.flatMap(([key]) => [key, key.replace(/^menu\./, '')]).filter(key => key.includes('.')));

// ---------- looking at what is there ----------
const SIDEWAYS = '.strip, .index-in, .ed-colors';                          // rows that scroll sideways on purpose
const TITLES = '.hero.app h1, h2, .group h3 > span, .drop-title, .pop-title, .ctitle, .appentry b, .appentry small, .brand > span, .kicker, .where summary span, .eyes-open span, .access-title > span, .drop-here b';
const TABS = '[role="radio"]:not(.ed-kind), .index button, .bulk button, .undo, .show, .chute';
const CONTROLS = 'button, input, summary';
const short = text => (text.length > 60 ? `${text.slice(0, 60)}…` : text);
const round = Math.round, name = node => (node.className ? `.${String(node.className).trim().split(/\s+/)[0]}` : node.localName);

// Every text and control under `root`, where it is on the screen, and what is wrong with it: [{ kind, text, says }].
function look(root) {
  const styles = new Map(), boxes = new Map(), wrong = [];
  const style = node => styles.get(node) ?? styles.set(node, getComputedStyle(node)).get(node);
  const box = node => boxes.get(node) ?? boxes.set(node, node.getBoundingClientRect()).get(node);
  const isPainted = node => { const s = style(node); return node.matches(CONTROLS) || s.boxShadow !== 'none' || s.backgroundImage !== 'none' || !/^(transparent|rgba\(.*, 0\))$/.test(s.backgroundColor) || parseFloat(s.borderTopWidth) > 0; };
  const add = (kind, text, says) => wrong.push({ kind, text, says });

  const things = [], walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
    node => (node.nodeType === 1 && (node.matches('.said, .ed-said, [hidden], svg, canvas, details:not([open]) > :not(summary)') || !node.getClientRects().length) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT));
  for (let node = walker.currentNode; node; node = walker.nextNode()) {
    const parent = node.nodeType === 1 ? node : node.parentElement;
    if (style(parent).visibility === 'hidden') continue;
    if (node.nodeType === 1) {
      if (node.matches(CONTROLS)) things.push({ node, text: plain(node.getAttribute('aria-label') || node.innerText || words(node)), lines: [box(node)] });
    } else if (node.data.trim()) {
      const range = document.createRange();
      range.selectNodeContents(node);
      // (Letters are lower than their line: without a fifth of it above and below, lines that touch don't count.)
      const lines = [...range.getClientRects()].filter(r => r.width > 0).map(r => new DOMRect(r.x, r.y + r.height / 5, r.width, r.height * 3 / 5));
      if (lines.length) things.push({ node, text: plain(node.data), lines, isText: true });
    }
  }

  const readable = (from, text) => {                           // whether all of it can be read in another way
    const more = from.nextElementSibling;
    return plain(from.closest('[title]')?.title ?? '').includes(text) || (more?.matches('.link') && more.getClientRects().length > 0);
  };
  const outside = new Set();                                    // the controls that stick out: what is in them isn't said again
  for (const thing of things) {
    const { node, text, lines, isText } = thing, parent = isText ? node.parentElement : node;
    const all = { left: Math.min(...lines.map(r => r.left)), right: Math.max(...lines.map(r => r.right)), top: Math.min(...lines.map(r => r.top)), bottom: Math.max(...lines.map(r => r.bottom)) };
    let across = true, down = true, said = false;
    for (let at = isText ? parent : parent.parentElement; at && (across || down); at = at === root ? null : at.parentElement) {
      const s = style(at), r = box(at), scrolls = value => ['auto', 'scroll'].includes(value);
      // (An inline element has no box of its own around its text.)
      if (s.display === 'inline' || at.matches('.ed-mark')) continue;   // (nor does a frame on the grid, whose name is on it)
      const overX = across ? Math.max(all.right - r.right, r.left - all.left) : 0, overY = down ? Math.max(all.bottom - r.bottom, r.top - all.top) : 0;
      if (across && scrolls(s.overflowX) && at.matches(SIDEWAYS)) across = false;
      if (down && scrolls(s.overflowY)) down = false;
      const over = Math.max(across ? overX : 0, down ? overY : 0);
      if (over <= 1 || said) continue;
      const cuts = (across && overX > 1 && s.overflowX !== 'visible' && !scrolls(s.overflowX)) || (down && overY > 1 && s.overflowY !== 'visible' && !scrolls(s.overflowY));
      if (cuts && isText && at !== one('.companion-settings')) { if (!readable(at, text)) add('cut', text, `cut off by ${round(Math.max(over, across ? at.scrollWidth - at.clientWidth : 0))} px in ${name(at)}`); said = true; }
      else if (cuts || scrolls(s.overflowX) || isPainted(at)) {
        if (!isText) outside.add(node);
        if (!outside.has(isText ? parent.closest(CONTROLS) : null)) add('out', text, `sticks out of ${name(at)} by ${round(over)} px`);
        said = true;
      }
    }
    // Where it can be seen: what is hidden lies over nothing. (The page and the list are looked at as if all of them
    // were in view.)
    thing.seen = lines.map(({ left, right, top, bottom }) => {
      for (let at = isText ? parent : parent.parentElement; at && at !== root && !at.matches('.companion-settings'); at = at.parentElement) {
        const { overflowX, overflowY } = style(at), edge = box(at), hides = value => ['hidden', 'clip'].includes(value);
        if (hides(overflowX) || at.matches(SIDEWAYS)) { left = Math.max(left, edge.left); right = Math.min(right, edge.right); }
        if (hides(overflowY)) { top = Math.max(top, edge.top); bottom = Math.min(bottom, edge.bottom); }
      }
      return { left, right, top, bottom };
    }).filter(r => r.right > r.left && r.bottom > r.top + 1);   // (of a line that is cut off a hair can be left)
    // The "…" of a text that is a hair too wide, and a search field's words, which are no text of the page.
    if (isText && !said && style(parent).textOverflow === 'ellipsis' && parent.scrollWidth > parent.clientWidth && !readable(parent, text)) add('cut', text, `cut off by ${parent.scrollWidth - parent.clientWidth} px in ${name(parent)}`);
    if (node.placeholder) {
      const paint = document.createElement('canvas').getContext('2d'), s = style(node);
      paint.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
      const over = paint.measureText(node.placeholder).width - node.clientWidth + parseFloat(s.paddingLeft) + parseFloat(s.paddingRight);
      if (over > 0) add('cut', node.placeholder, `cut off by ${round(over)} px in its field`);
    }
  }
  for (const pane of root.querySelectorAll('.main, .list, .side')) if (pane.scrollWidth > pane.clientWidth + 1) add('out', name(pane), `is ${pane.scrollWidth - pane.clientWidth} px wider than its place`);

  // Over one another: controls, and texts that are in none, or in the same one. (In pictures the switch is in the
  // corner of the button that opens the page.)
  const pieces = things.flatMap(({ node, text, seen, isText }) => seen.map(r => ({ node, text, r, within: isText ? node.parentElement.closest(CONTROLS) : null }))).sort((a, b) => a.r.top - b.r.top);
  pieces.forEach((a, i) => {
    for (let k = i + 1; k < pieces.length && pieces[k].r.top < a.r.bottom - 1; k++) {
      const b = pieces[k], wide = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      if (wide <= 1 || a.within !== b.within || a.node === b.node || [a, b].some(p => p.node.matches?.('.tile-on'))) continue;
      add('over', a.text, `lies over “${short(b.text)}” by ${round(wide)} px`);
    }
  });

  const linesOf = node => {
    const rows = [];
    for (const { node: at, seen, isText } of things) if (isText && node.contains(at)) for (const r of seen) if (!rows.some(row => r.top < row.bottom && r.bottom > row.top)) rows.push(r);
    return rows.length;
  };
  // (An unfinished one says so under its name, and has no picture when it's from a newer version. What a drawing can begin
  // with is a card with a name and a sentence under it, both as long as they are: two lines each. A question about a file
  // has a button with the name of the one it's about. An app's tile without an icon has a letter, a name and why.)
  for (const [which, most] of [[TITLES, 1], [TABS, 1], ['button:not(.foe, .unready button, .answer button, .ed-kind, .ed-from, .app-list .tile-pick)', 2], ['.foe, .ed-kind, .ed-from, .app-list .tile-pick', 4], ['.unready:not(.locked) button, .answer button', 3], ['.unready.locked button', 5]]) for (const node of root.querySelectorAll(which)) {
    const lines = node.getClientRects().length ? linesOf(node) : 0;
    if (lines > most) add('lines', plain(node.textContent), `takes ${lines} lines, not ${most}`);
  }
  // A choice's buttons may take more rows, evenly (dom.js balance), but not one each.
  for (const seg of root.querySelectorAll('.seg')) {
    const tops = [...seg.querySelectorAll('button')].filter(b => b.getClientRects().length).map(b => round(box(b).top));
    if (tops.length > 2 && new Set(tops).size === tops.length) add('lines', plain(seg.getAttribute('aria-label') ?? ''), 'has its buttons one under the other');
  }
  return wrong;
}
// Every text a person reads, sees when pointing at something, or hears there.
function textsIn(root) {
  const said = [], walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
    node => (node.nodeType === 1 && (node.matches('.said, .ed-said') || !node.getClientRects().length) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT));
  for (let node = walker.currentNode; node; node = walker.nextNode()) {
    if (node.nodeType === 1) said.push(...['title', 'aria-label', 'placeholder'].map(key => node.getAttribute(key) ?? '')); else said.push(node.data);
  }
  return new Set(said.map(plain).filter(Boolean));
}

// ---------- one language ----------
const seen = new Set(ENGLISH.map(([, text]) => text));         // what English says anywhere, also with names filled in
const looked = new Set();                                      // the texts that were looked at, in English
let code = 'en', own = [], keyOf = () => null, found = [];     // found: per way, a line for each thing that is wrong
async function language(next) {
  await speak(code = next);
  own = code === 'en' ? ENGLISH : await tableOf(`/i18n/${code}.json`);
  keyOf = keysIn(own);
  found = WAYS.map(() => new Map());
}
const inWords = ({ text, says }) => `“${short(text)}”${keyOf(text) ? ` (${keyOf(text)})` : ''} ${says}`;
function strangers(root) {
  const mine = new Set(own.map(([, text]) => text)), out = [];
  for (const text of textsIn(root)) {
    if (KEYS.has(text) || /\{\w+\}/.test(text)) out.push({ kind: 'key', text, says: 'is a key, not a text' });
    else if (code === 'en') { seen.add(text); looked.add(text); }
    else if (seen.has(text) && /\p{L}{2}/u.test(text) && !mine.has(text) && !isName(text)) out.push({ kind: 'english', text, says: 'is still English' });
  }
  return out;
}
let turn = 0, barsNow = null;
async function visit(where, root = () => one('.companion-settings')) {
  const ways = [...WAYS.keys()];
  for (const i of turn++ % 2 ? ways.reverse() : ways) {        // (from the one it has, so it changes less often)
    const [width, height] = WAYS[i].size;
    if (one('.companion-settings').offsetWidth !== width) await size(width, height);
    if (barsNow !== WAYS[i].bars) await bars(barsNow = WAYS[i].bars);
    for (const pane of all('.main, .list, .ed-about, .ed-colors')) pane.scrollTo(0, 0);
    for (const problem of [...look(root()), ...strangers(root())]) {
      const line = inWords(problem);
      if (!found[i].has(line)) found[i].set(line, where);
    }
  }
}

// ---------- what the menu can show ----------
const png = async (picture, file) => new File([await encodePng(picture)], file, { type: 'image/png' });
const isMade = () => Object.keys(companions).filter(made.isMade);
async function come(which, file) {
  const before = isMade();
  panel.takeFiles([await png(TEST_SKINS[which].draw(), file)]);
  await until(() => isMade().length > before.length && !one('.make[aria-busy]'), `${file} becoming a companion`);
  return isMade().find(id => !before.includes(id));
}
// A press whose answer takes a while.
async function pressed(key, done, what = key) { focusOn(key).click(); await until(done, what); }
const REFUSALS = Object.keys(STRINGS).filter(key => key.startsWith('made.no.')).map(key => key.slice('made.no.'.length));
// An answer of the app that waits until what this gives is called.
const late = command => { let answer; app.wait[command] = new Promise(done => { answer = done; }); return () => { delete app.wait[command]; answer(); }; };
const refused = which => ({ refused: { code: which, text: t(`made.no.${which}`) } });
const PNG = new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);   // (how a skin's file begins)
const page = () => one('.main'), side = () => one('.side');
const { addSkin, useFile, change, remove, restore, get } = made;

// The Mac asks before the app may look at the screen, once: afterwards the row says where that is switched on.
async function beforeAccess() {
  panel.openApp('places');
  await until(() => focusOn('lang:de') && one('.access-row'), 'App settings');
  await visit('App settings, before the Mac was asked', page);
}
// What takes the picked color (ui/recolor.js), with everything it can say.
async function colors(nova) {
  const press = key => one('.recolor-pick').dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })), row = () => one('.recolor');
  const says = () => one('.recolor-says').textContent, said = new Set();
  // Steps to every one of them, and looks at the row wherever it says something new.
  async function all(id, where) {
    press('Home');
    for (const _ of colorGroups(companions[id].design).groups) {
      if (!said.has(says())) { said.add(says()); await visit(`${where}: ${says()}`, row); }
      press('ArrowRight');
    }
  }
  await openPage(nova);
  await pressed('recolor', () => one('.recolor .hint'));
  await visit('what takes the color, before one is picked', page);
  runtime.setCompanion(nova, { skin: 'gold' });
  await until(() => one('.recolor-pick'), 'its pictures');
  await all(nova, 'what takes the color');
  // In each part one color of a group on, the other off.
  const { design } = companions[nova], { names, keep } = choicesOf(design);
  runtime.setCompanion(nova, { paint: Object.fromEntries(colorGroups(design).groups.flatMap(g => g.letters.map((letter, i) => [names.get(letter), i % 2 ? !keep.has(g.letters[0]) : keep.has(g.letters[0])]))) });
  await until(() => focusOn('recolor:back'), 'its choice');
  await all(nova, 'some of it changed');
  await visit('some of it changed', page);
  await pressed('recolor:back', () => focusOn('undo'));
  await visit('as it was, with an Undo', row);
  runtime.setCompanion(nova, { skin: 'original', paint: {} });
  // One of ours has no names for its parts, and one that its design colors in part.
  const inPart = Object.keys(companions).find(id => { const { design } = companions[id], { keep } = choicesOf(design); return !design.plan && colorGroups(design).groups.some(g => new Set(g.letters.map(letter => keep.has(letter))).size === 2); });
  runtime.setCompanion(inPart, { skin: 'red' });
  await openPage(inPart);
  await pressed('recolor', () => one('.recolor-pick'));
  await all(inPart, 'one of ours');
  runtime.setCompanion(inPart, { skin: 'original' });
}
// What comes of files somebody gave: every question, what became of Replace, and what can't be used.
async function given(nova) {
  const { takeIn, remove, deleted, nameOf } = made, name = longest(), was = { kind: 'companion', name };
  const ask = { ask: 'replace', id: nova, kind: 'companion', name, was }, no = key => ({ refused: { code: 'no', text: t(key) } });
  const answers = { version: ask, named: { ...ask, name: `${name.slice(0, -1)}M` }, other: { ...ask, kind: 'companion-skin' }, both: { ...ask, ask: 'both', kind: 'companion-skin', was: { ...was, kind: 'companion-skin' } }, closed: { ...ask, ask: 'newer' }, newer: { ...ask, ask: 'newer', was: null },
    skin: { id: 'my-skin', kind: 'companion-skin' }, animation: { id: 'my-animation', kind: 'companion-animation' }, same: { id: 'my-skin', kind: 'companion-skin', same: true } };
  for (const key of Object.keys(STRINGS).filter(key => key.startsWith('made.take.no.'))) answers[key] = no(key);
  const button = (row, at) => row.querySelector(`[data-focus$=":${at}"]`), give = async names => {
    panel.takeFiles(names.map(one => new File([one], `${one}.json`)));
    await until(() => !one('.make[aria-busy]') && all('.answer-file').some(file => file.textContent === `${names.at(-1)}.json`), 'the answers');
  };
  made.nameOf = longest;
  made.takeIn = async text => answers[text];
  try {
    answers.here = { id: nova, same: true };
    panel.takeFiles([new File(['here'], 'here.json')]);
    await until(() => page().textContent.includes(t('made.take.here', { name })), 'its page');
    await visit('one that is here already, on its page', page);
    delete answers.here;
    const names = Object.keys(answers);
    while (names.length) {
      await give(names.splice(0, 8));
      await visit('answers to files somebody gave', page);
      while (one('.answer [data-focus$=":no"]')) { const row = one('.answer [data-focus$=":no"]').closest('.answer'); await press(button(row, 'no'), () => !row.isConnected); }
    }
    // Replaced: the old one is in the list of the deleted ones, or it couldn't be deleted.
    made.takeIn = async (text, how) => (how.how ? { id: nova, onScreen: true } : ask);
    made.deleted = async () => ({ rows: [{ id: nova, rev: 1, at: Date.now(), name, design: companions[nova].design, source: null, draft: null }], more: false, days: 30 });
    for (const [key, answer] of [['made.take.inBin', { id: nova, rev: 1 }], ['made.take.notReplaced', no('made.no.not-deleted')]]) {
      made.remove = async () => answer;
      await give([key]);
      await pressed(button(one('.answer'), 'replace').dataset.focus, () => one('.answer').textContent.includes(t(key, { name })), 'what became of it');
      await visit(`after Replace (${key})`, page);
    }
  } finally { Object.assign(made, { takeIn, remove, deleted, nameOf }); }
}
// What was deleted lately: every age, an unfinished one, the longest name, and why one can't come back.
async function deletedLately(nova) {
  const { deleted, restoreDeleted } = made, { design } = companions[nova], day = 864e5, now = Date.now();
  const row = (n, at, more) => ({ id: `my-00000000000${n}`, rev: n, at, name: longest(), design, source: null, draft: null, ...more });
  let rows = [row(1, now), row(2, now - day), row(3, now - 25 * day), row(4, now - 300 * day, { rev: null, design: null }), row(5, now - 301 * day)];
  made.deleted = async () => ({ rows, more: true, days: 30 });
  try {
    await openPage(nova);
    await press(focusOn('makeentry'), () => one('.make') !== null);
    await until(() => focusOn('back:my-000000000005'), 'the deleted ones');
    if (!focusOn('made:bin').closest('details').open) focusOn('made:bin').click();
    await until(() => focusOn('made:bin').closest('details').open, 'the list');
    for (const [n, code, key] of [[1, 'not-restored', 'made.no.not-restored'], [3, 'not-shown', 'made.bin.no.not-shown'], [5, 'gone', 'made.no.gone']]) {
      made.restoreDeleted = async () => ({ refused: { code, text: t(key) } });
      if (code !== 'not-restored') rows = rows.filter(one => one.rev !== n);
      await pressed(`back:my-00000000000${n}`, () => one('.bin').textContent.includes(t(key)), 'why not');
      await visit(`“Recently deleted”: ${code}`, page);
    }
    focusOn('made:bin').click();
  } finally { Object.assign(made, { deleted, restoreDeleted }); }
}
async function tour([nova, zuzu]) {
  for (const id of [nova, zuzu]) await made.change(id, { name: longest() });
  await until(() => [nova, zuzu].every(id => companions[id].design.name === longest()), 'the long names');

  // the list and a companion
  await onScreen(['bit', 'clawd', nova]);
  await openPage('bit');
  await visit("Bit's page and the list");
  runtime.setCompanion('bit', { activity: 'still' });
  await until(() => one('.still-hint'), 'Bit being still');
  focusOn('show:walk:near').click();
  await until(() => one('.why'), 'the answer that it can’t be shown');
  await press(focusOn('allOff:travel'), () => focusOn('undo') !== null);
  await visit('Bit still, with an Undo and a Show me that couldn’t be played', page);
  await press(focusOn('show:fight.duel:fight.duel'), () => one('.pop') !== null);
  await visit('who could fight with Bit', () => one('.pop'));
  await press(one('.main h1').parentNode, () => one('.pop') === null);
  app.plays = true;                                             // (it takes the answer away again)
  focusOn('show:walk:near').click();
  await until(() => !one('.why'), 'the end of that answer');
  app.plays = false;
  runtime.setCompanion('bit', { activity: null, does: {} });
  for (const last of [false, true]) {
    app.tell({ type: 'failed', id: 'bit', last });
    await until(() => one('.hero .note') && !focusOn('tryAgain') === last, 'Bit having stopped');
    await visit(`Bit stopped${last ? ' too often' : ''}`, page);
  }
  await pressed('hero:onScreen', () => !one('.hero .note'));

  // the list when it finds nobody, in pictures, and after a Delete
  const find = text => { const field = one('.search input'); field.value = text; field.dispatchEvent(new Event('input', { bubbles: true })); };
  find('qqqq');
  await until(() => one('.empty'), 'an empty list');
  await visit('a search that finds nobody', side);
  find('');
  await onScreen([]);
  await press(focusOn('filter:on'), () => one('.empty') !== null);
  await visit('nobody on screen', side);
  find(longest());
  await until(() => one('.empty p').textContent.includes(longest()), 'nobody of that name');
  await visit('nobody of that name on screen', side);
  find('');
  await press(focusOn('filter:all'), () => !one('.empty'));
  await onScreen(['bit', 'clawd', nova]);
  await openPage(zuzu);
  let gone;
  made.remove = async id => (gone = await remove(id));
  await pressed('made:delete', () => focusOn(`undo:${zuzu}`));
  made.remove = remove;
  await visit('Zuzu deleted', side);
  await press(focusOn('list:grid'), () => one('.tile-pick') !== null);
  for (const why of ['not-restored', 'gone']) {                // (after the second there is nothing left to undo)
    made.restore = async () => refused(why);
    const row = one('.deleted').textContent;
    focusOn(`undo:${zuzu}`).click();
    await until(() => one('.deleted')?.textContent !== row, 'the reason');
    await visit(`Zuzu can't come back (${why}), in pictures`, side);
  }
  await openPage(nova);
  await until(() => one('.tag'), 'what only Nova can do');
  await visit('the only one a person made, with the longest name', page);
  made.restore = restore;
  await made.restore(zuzu, gone.rev);
  await until(() => companions[zuzu], 'Zuzu coming back');
  await press(focusOn('list:list'), () => !one('.tile-pick'));
  await press(focusOn('filter:on'), () => all('.pick').length < 9);   // (a short list from here on: it's drawn sooner)

  // App settings
  panel.openApp('places');
  await until(() => one('.access-row'), 'App settings');
  await visit('App settings, after the Mac was asked', page);
  runtime.setOptions({ weather: { kind: 'snow' } });
  await until(() => focusOn('weather.balls'), 'the weather\'s rows');
  await visit('App settings, where it snows now and then', page);
  runtime.setOptions({ weather: { kind: 'off' } });
  config.dock = false;
  app.given = true;
  dispatchEvent(new Event('focus'));
  await until(() => focusOn('place:icons'), 'the places');
  await visit('App settings, on Windows', page);
  config.dock = true;
  panel.refresh();
  await frames();
  await visit('App settings, on a Mac', page);
  app.given = false;
  dispatchEvent(new Event('focus'));
  await until(() => !focusOn('place:apps'), 'the places going away');      // (the widgets need no permission)
  await visit('App settings, after the permission was taken away', page);   // (what to do about an entry that doesn't count)

  // "Make your own"
  config.madeProblems = [{ file: 'my-one.json', problem: 'newer' }, { file: 'my-two.json', problem: 'damaged' }, {}];
  await press(focusOn('makeentry'), () => one('.make') !== null);
  if (!one('.where').open) one('.where summary').click();
  await until(() => one('.where').open, 'where the file is');
  await visit('“Make your own”');
  config.madeProblems = [];
  await onScreen(['bit', nova]);
  // The files' names say what comes of each, ten at once at most.
  const answers = { question: { unsure: true }, on: { id: nova, onScreen: true }, unsaved: { id: 'bit', onScreen: true, unsaved: true }, off: { id: zuzu, onScreen: false },
    ...Object.fromEntries(REFUSALS.map(which => [which, refused(which)])) };
  let open;
  const gate = new Promise(done => { open = done; });
  made.addSkin = async (bytes, file) => { await gate; return answers[file.replace('.png', '')]; };
  const batches = [], names = Object.keys(answers);
  while (names.length) batches.push(names.splice(0, 10));
  batches.at(-1).push(...Array.from({ length: 11 }, () => batches[0][0]));   // (more than ten: it says so)
  for (const batch of batches) {
    panel.takeFiles(batch.map(name => new File([PNG], `${name}.png`)));
    if (batch === batches[0]) {
      await until(() => one('.make[aria-busy]'), 'opening');
      await visit('files being opened', page);
      open();
    }
    await until(() => !one('.make[aria-busy]') && all('.answer-file').some(file => file.textContent.startsWith(batch[1])), 'the answers');
    await visit('answers to files', page);
  }
  made.addSkin = addSkin;
  await given(nova);
  await deletedLately(nova);

  // one of a person's own: every part of its card, then what stands under its switch
  await openPage(zuzu);
  await until(() => one('.eyes-face'), 'the eyes, which are not clear');
  made.change = async () => refused('no-picture');
  made.useFile = async () => ({ unsure: true });
  await pressed('made:arms:wide', () => all('.main .note').length === 1);
  focusOn('made:other').click();
  const other = one('input[data-files="other"]'), file = new DataTransfer();
  file.items.add(new File([PNG], 'other.png'));
  other.files = file.files;
  other.dispatchEvent(new Event('change', { bubbles: true }));
  await until(() => focusOn('made:yes'), 'the question');
  Object.assign(made, { change, useFile });
  await visit("Zuzu's page: eyes not clear, a change refused, another file asked about");
  app.fail.set_on_screen = 'list-not-saved';
  await pressed('hero:onScreen', () => one('.hero .note'), 'what the switch says');
  await visit('Zuzu on screen, but not saved', page);
  delete app.fail.set_on_screen;
  await openPage(nova);
  if (!one('.eyes-face')) await press(focusOn('made:eyes'), () => one('.eyes-face') !== null);
  await until(() => all('.eye-frame').some(frame => !frame.hidden), 'its eyes');
  for (const last of [false, true]) {
    app.tell({ type: 'failed', id: nova, last });
    await until(() => one('.hero .note') && !focusOn('tryAgain') === last, 'Nova having stopped');
    await visit(`Nova stopped${last ? ' too often' : ''}, its eyes clear`, page);
  }
  await onScreen(['bit']);
  await onScreen(['bit', nova]);
  await until(() => !one('.hero .note'), 'Nova being back');
  await colors(nova);
  await openPage(nova);
  made.get = id => ({ ...get(id), locked: true });
  panel.refresh();
  await until(() => !focusOn('made:name'), 'a page that can’t be changed');
  await visit('Nova, from a newer version', page);
  made.get = get;
  const { canSave, isFromIcon } = made;
  Object.assign(made, { canSave: () => false, isFromIcon: () => true });
  panel.refresh();
  await until(() => page().textContent.includes(t('made.saveIcon')), 'one that was made from an app’s icon');
  await visit('Nova, made from an app’s icon', page);
  Object.assign(made, { canSave, isFromIcon });
  panel.refresh();
  const { saveFile } = made;
  for (const key of Object.keys(STRINGS).filter(key => key.startsWith('made.save.no.'))) {
    const text = t(key, { name: longest() });  // (one of them says whose it is)
    made.saveFile = async () => ({ refused: { code: 'no', text } });
    await until(() => focusOn('made:save'), 'its card');
    await pressed('made:save', () => page().textContent.includes(text), 'why it isn’t saved');
    await visit(`Nova, not saved as a file: ${key}`, page);
  }
  made.saveFile = saveFile;

  // everyone paused, and what the window has to say above the page
  runtime.setOptions({ alive: false });
  app.tell({ type: 'paused', on: true });
  const listRefused = expectRefusal('list-not-saved');
  app.fail.set_on_screen = 'list-not-saved';
  await until(() => focusOn('made:resume') && one('.notice'), 'the pause');
  focusOn('onscreen:bit').click();
  await until(() => all('.notice').length === 2, 'the list not being saved');
  listRefused();
  delete app.fail.set_on_screen;
  // (Here the list has the least room. There will be more companions one day than there are now.)
  for (const [key, many] of [['on', 125], ['all', 1250]]) { const button = focusOn(`filter:${key}`); button.textContent = button.textContent.replace(/\d+/, many); }
  await visit('everyone paused, two messages above the page, ten times as many companions');
  config.dock = false;
  panel.refresh();
  await frames();
  await visit('everyone paused, on Windows', () => one('.notices'));
  config.dock = true;
  await pressed('notice:1', () => all('.notice').length === 1);
  app.tell({ type: 'paused', on: false });
  runtime.setOptions({ alive: true });
  await until(() => !one('.notice'), 'the end of the pause');

  // closing while something isn't saved: each of the reasons, and the same for Quit, which says afterwards that all is saved
  const says = key => one('.notice')?.textContent.includes(t(key));
  const closing = async (what, over, { quits = false } = {}) => {
    app.held = quits ? 'quit' : 'closing';
    app.tell({ type: 'closing', ticket: 1, wait: 700 });
    await until(() => says(quits ? 'closing.quitAgain' : 'closing.again'), what);
    await visit(`${quits ? 'quitting' : 'closing'}, ${what}`);
    over();
    if (quits) {
      await until(() => says('closing.saved'), 'that all is saved');
      await visit('quitting, all is saved by now');
      focusOn('notice:0').click();
    }
    await until(() => !one('.notice'), 'the end of that message');
  };
  const writeRefused = expectRefusal('write-failed');
  app.fail.store_set = 'write-failed';
  runtime.setCompanion('bit', { size: 1 });
  await closing('a setting couldn’t be saved', () => focusOn('notice:0').click());
  writeRefused();
  delete app.fail.store_set;
  const settingsCome = late('store_set');
  runtime.setCompanion('bit', { size: 0 });
  await closing('settings on their way', settingsCome);
  const itComes = late('made_save');
  focusOn('made:arms:wide').click();
  await closing('a companion on its way', itComes);
  const itComesLater = late('made_save');
  focusOn('made:arms:auto').click();
  await closing('a companion on its way', itComesLater, { quits: true });
  await made.change(nova, { arms: 'auto' });

  // a file held over the window
  const held = new DataTransfer();
  held.items.add(new File(['-'], 'held.png', { type: 'image/png' }));
  const drag = setInterval(() => page().dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: held })), 100);
  try {
    await until(() => !one('.drop-here').hidden, 'the sign for a file');
    await visit('a file over the window', () => one('.drop-here'));
  } finally { clearInterval(drag); }
  await until(() => one('.drop-here').hidden, 'the sign going away');
  await press(focusOn('filter:all'), () => all('.pick').length > 9);
  if (own.some(([key]) => key === 'menu.made.colorStart')) await coloring();
  if (own.some(([key]) => key === 'menu.apps.card')) await fromAnApp();
}

// A companion made of an app's icon, in each language that has the texts for it: the list, one app, and each of their sentences.
async function fromAnApp() {
  const { Worker } = window, { addDrawn } = made, is = (selector, key, values) => () => one(selector)?.getClientRects().length > 0 && one(selector).textContent.includes(t(key, values));
  const long = { ...APPS[0], id: 'made-up-998', name: longest() }, wordy = { ...APPS[1], id: 'made-up-997', name: 'Amber Barrow Professional Edition 2026', files: [] }, [without, some] = [APPS.find(({ id }) => !hasIcon(id)), APPS[7]];
  const tile = ({ id }) => focusOn(`apps:app:${id}`), open = async () => { await pressed('makeentry', () => focusOn('made:app')); focusOn('made:app').click(); };
  const isDrawn = () => all('.app-list .tile-pic').length > 0 && all('.app-list .tile-pic').slice(0, 12).every(place => place.firstChild);
  const pick = async (which, done, what) => { await until(() => tile(which), 'the apps'); tile(which).click(); await until(done, what); };
  const toList = () => pressed('apps:other', () => !one('.app-list').hidden, 'the list');
  // In place of the worker that makes the companions: one that says what the script wants.
  const saying = answer => { window.Worker = class { terminate() {} postMessage({ wish }) { if (wish) setTimeout(() => this.onmessage?.({ data: answer }), 0); } }; };
  app.apps = [long, wordy, ...APPS.slice(2, 60)];
  try {
    const listCome = late('installed_apps');
    await open();
    await until(is('.app-list .empty', 'apps.looking'), 'that it looks for them');
    await visit('the apps, on their way', page);
    listCome();
    await until(isDrawn, 'the apps');
    await visit('the apps', page);
    tile(without).click();
    await until(is('.app-why', 'apps.no.icon', { name: without.name }), 'why nothing comes of that one');
    await visit('an app without an icon', page);
    const field = focusOn('apps:find'), find = text => { field.value = text; field.dispatchEvent(new Event('input', { bubbles: true })); };
    find(`${longest()}W`);
    await until(is('.app-list .empty', 'apps.findNone', { q: `${longest()}W` }), 'no app of that name');
    await visit('no app of that name', page);
    find('');

    // One of them. (Long names of apps that somebody has are as long as they are.)
    const iconComes = late('installed_app_icon');
    await pick(some, is('.app-line', 'apps.making'), 'that they are made');
    await visit('one app, its companions on their way', page);
    iconComes();
    await until(is('.app-line', 'apps.whichOne'), 'its companions');
    await visit('one app', page);
    for (const [code, key] of [['not-shown', 'apps.no.not-shown'], ...REFUSALS.map(which => [which, `made.no.${which}`]).sort(([, a], [, b]) => t(b).length - t(a).length).slice(0, 1)]) {
      made.addDrawn = async () => refused(code);
      await pressed('apps:use', is('.app-no', key), 'why it isn’t used');
      await visit(`one app, not used: ${code}`, page);
    }
    made.addDrawn = addDrawn;
    await toList();
    await pick(long, is('.app-line', 'apps.whichOne'), 'its companions');
    await visit('one app with the longest name', page);
    await toList();
    const { characters: [first] } = createMarker({ width: 256, height: 256, data: iconOf(some.id, 256) })({ name: some.name, category: null });
    for (const [answer, key] of [[{ characters: [first] }, 'apps.onlyOne'], [{ problem: 'empty' }, 'apps.no.empty'], [{ problem: 'slow' }, 'apps.no.slow']]) {
      saying(answer);
      await pick(some, is('.app-line', key), key);
      await visit(`one app: ${key}`, page);
      await toList();
    }
    window.Worker = Worker;
    app.fail.installed_app_icon = 'gone';
    await pick(some, is('.app-line', 'apps.no.icon', { name: some.name }), 'that its icon can’t be read');
    await visit('one app whose icon can’t be read', page);
    delete app.fail.installed_app_icon;

    // No list, and apps that were dropped.
    app.fail.installed_apps = 'failed';
    await open();
    await until(is('.app-list .empty', 'apps.failed'), 'that they can’t be listed');
    await visit('no list of the apps', page);
    delete app.fail.installed_apps;
    await pressed('apps:back', () => focusOn('made:app'), '“Make your own”');
    panel.takeFiles([new File(['-'], some.files[0]), new File(['-'], 'notes.json')]);
    await until(() => all('.answer').some(row => row.textContent.includes(t('apps.dropped', { name: some.name }))), 'the question about it');
    await visit('an app among the files', page);
    const row = all('.answer').find(row => row.textContent.includes(some.files[0]));
    row.querySelector('[data-focus$=":no"]').click();
    await until(() => !row.isConnected, 'its going');
  } finally { Object.assign(window, { Worker }); made.addDrawn = addDrawn; app.apps = APPS.slice(0, 60); delete app.fail.installed_apps; delete app.fail.installed_app_icon; }
}

// Coloring one, in each language that has the texts for it. (The others name them as still English, on "Make your own".)
const area = (c0, r0, c1, r1) => Array.from({ length: (c1 - c0 + 1) * (r1 - r0 + 1) }, (_, i) => [c0 + i % (c1 - c0 + 1), r0 + Math.floor(i / (c1 - c0 + 1))]);
async function stroke(...squares) {
  const paper = one('.ed-paper'), { left, top } = paper.getBoundingClientRect(), sq = parseFloat(paper.style.getPropertyValue('--sq'));
  const send = (type, [c, r]) => paper.dispatchEvent(new PointerEvent(type, { clientX: left + (c + 0.5) * sq, clientY: top + (r + 0.5) * sq, pointerId: 1, pointerType: 'mouse', button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1, isPrimary: true, bubbles: true, cancelable: true }));
  send('pointerdown', squares[0]);
  for (const square of squares.slice(1)) send('pointermove', square);
  send('pointerup', squares.at(-1));
  await frames();
}
async function coloring() {
  const { drafts } = window.__companions, { open, discard, problems } = drafts, refusing = text => async () => ({ refused: { code: 'failed', text } });
  const luma = newMadeId(), unnamed = newMadeId(), newer = newMadeId(), locked = JSON.stringify({ format: 'companion-draft', version: 99 });
  const colored = kind => paint(paint(emptySource(kind, 16, 16), 'front', area(4, 4, 11, 11), '#3db4f5'), 'front', [[6, 6], [6, 7], [9, 6], [9, 7]], '#1b2a40');

  // unfinished ones: on "Make your own" and in the list
  await drafts.keep(luma, colored('noLegs'), 'Luma');
  await drafts.keep(unnamed, paint(emptySource('legs', 16, 16), 'front', area(4, 4, 11, 11), '#e5484d'));
  app.drafts(newer, locked);
  drafts.problems = () => [{ problem: 'damaged' }];
  await pressed('makeentry', () => all('.draft').length === 3, 'the unfinished ones');
  drafts.discard = refusing(t('made.draft.no.write-failed'));
  await pressed(`discard:${unnamed}`, () => all('.draft small').length === 2, 'why it can’t be discarded');
  drafts.discard = discard;
  await pressed(`discard:${luma}`, () => focusOn(`undo:draft:${luma}`), 'the Undo');
  await visit('“Make your own” with unfinished ones, one just discarded', page);
  await drafts.undoDiscard(luma);
  await until(() => focusOn(`continue:${luma}`), 'its coming back');
  await visit('“Make your own” with unfinished ones, and the list with them');
  await press(focusOn('list:grid'), () => one('.tile-pick') !== null);
  await visit('unfinished ones in pictures', side);
  await press(focusOn('list:list'), () => !one('.tile-pick'));
  drafts.problems = problems;

  // what is said above the menu about one of them (a counted text for one and for several, and every name as long as it can be)
  const about = Object.keys(STRINGS).filter(key => /^made\.(draft\.|since)/.test(key)).flatMap(key => (typeof STRINGS[key] === 'object' ? [1, 2] : [1]).map(n => [key, n]));
  for (const [key, n] of about) {
    drafts.open = refusing(t(key, { n, name: longest(), which: `${longest()}, …`, names: `${longest()}, ${longest()}` }));
    await pressed(`roster:${unnamed}`, () => one('.notice'), 'the message');
    await visit(`about an unfinished one: ${key}`, () => one('.notices'));
    await pressed('notice:0', () => !one('.notice'), 'the end of the message');
  }
  drafts.open = open;

  // the page of one that was colored
  const source = colored('noLegs');
  await drafts.use(luma, { design: build(source, { name: 'Luma' }).design, source, name: 'Luma' });
  await openPage(luma);
  await until(() => focusOn('made:edit'), 'Edit');
  await visit('one that was colored', page);
  await drafts.keep(luma, paint(source, 'front', [[5, 10]], '#e5484d'), 'Luma');
  drafts.discard = refusing(t('made.draft.no.write-failed'));
  await until(() => focusOn(`discard:${luma}`), 'its unfinished changes');
  const note = one('.hero .note').textContent;
  await pressed(`discard:${luma}`, () => one('.hero .note').textContent !== note, 'why they can’t be discarded');
  await visit('one with unfinished changes', page);
  drafts.discard = discard;
  await pressed(`discard:${luma}`, () => focusOn(`undo:draft:${luma}`), 'the Undo');
  await visit('one whose changes were discarded', page);
  app.drafts(luma, locked);
  await until(() => one('.hero .note')?.textContent.includes(t('made.draft.no.locked')), 'changes from a newer version');
  await visit('one whose changes are from a newer version', page);
  app.drafts(luma, null);

  // the editor: what it will be, an empty grid with each of the tools, then what is known of one
  const has = key => () => focusOn(key) !== null;
  await pressed('makeentry', has('made:color'));
  await pressed('made:color', has('start:legs'));
  for (const kind of ['legs', 'noLegs', 'floats']) {
    await pressed(`start:${kind}`, () => all('.ed-shape[data-shape]').length && all('.ed-shape[data-shape]').every(shape => shape.dataset.kind === kind), 'its shapes');
    await visit(`coloring, what it will be: ${kind}`);
  }
  await pressed('start:legs', () => focusOn('start:legs').classList.contains('on'));
  await pressed('start:empty', () => one('.ed-paper'), 'the grid');
  for (const tool of ['pencil', 'fill', 'picker', 'select', 'size']) {
    await pressed(`tool:${tool}`, () => focusOn(`tool:${tool}`).getAttribute('aria-pressed') === 'true');
    await visit(`coloring, an empty grid: ${tool}`);
  }
  await pressed('back', () => !one('.companion-maker'));
  await pressed(`roster:${unnamed}`, () => one('.ed-paper') && focusOn('known:eyes') && focusOn('blink:click'), 'the editor');
  await visit('coloring one without eyes');
  await pressed('blink:none', () => !focusOn('blink:none'));
  for (const [part, kind] of [['eyes', 'round'], ['arms', 'block'], ['legs', 'block2']]) {
    await pressed(`known:${part}`, () => focusOn(`ready:${part}:${kind}`), `the row ${part}`);
    await visit(`coloring, its ${part}`);
    await pressed(`ready:${part}:${kind}`, () => focusOn(`tint:${part}`), 'ready ones');
    await visit(`coloring, ready ${part}`);
  }
  await pressed('tint:legs', has('chooser:cancel'));
  await visit('coloring, the color of its legs');
  await pressed('chooser:cancel', () => !focusOn('chooser:cancel'));
  await pressed('view:side', has('side:drawn'));
  await visit('coloring, its side');
  await pressed('side:drawn', () => focusOn('side:drawn').classList.contains('on'));
  await stroke([1, 1], [2, 1]);
  await pressed('side:front', has('side:keep'));
  await visit('coloring, before its side goes');
  await pressed('side:keep', () => !focusOn('side:keep'));
  app.fail.draft_save = 'write-failed';
  await stroke([1, 3], [2, 3]);
  await until(() => one('.ed-bad') && one('.notice'), '“Not kept”');
  await visit('coloring, not kept');
  delete app.fail.draft_save;
  await pressed('back', () => !one('.companion-maker'));
  await until(() => !one('.notice'), 'the next try');

  await drafts.discard(unnamed);
  app.drafts(newer, null);
  await made.remove(luma);
  await until(() => !companions[luma] && !one('.unready'), 'all of them going');
  if (own.some(([key]) => key === 'menu.made.skin.make')) await itsSkins();
}

// One's own skins on a companion's page: every kind of line, and what is said above the menu.
async function itsSkins() {
  const { skins } = window.__companions, had = { ...skins }, back = () => Object.assign(skins, had), refusing = (key, code = 'failed', vars) => async () => ({ refused: { code, text: t(key, vars) } });
  const id = n => `my-00000000sk0${n}`, skin = (n, more) => ({ id: id(n), name: longest(), worn: false, look: null, draft: false, locked: false, ...more }), draft = n => ({ id: id(n), name: longest(), locked: false, skin: null });
  // Bit wears the first one, which is there; the others are only said to be.
  const { editor } = await had.open('bit'), its = openColoring(editor.design, { id: editor.id, name: longest() });
  its.choose(['B'], '#e5484d');
  await had.use('bit', editor.id, { skin: its.result(), name: longest() });
  const worn = skins.list('bit').skins[0], shows = given => { skins.list = whose => (whose === 'bit' ? { skins: [], drafts: [], missing: null, ...given } : had.list(whose)); panel.refresh(); };
  const button = (does, n = null) => `skin:${does}:bit:${n === null ? worn.id : id(n)}`;
  await openPage('bit');
  await until(() => focusOn(`own:${worn.id}`), 'the skin');
  shows({ skins: [{ ...worn, draft: true }, skin(1), skin(2, { look: { what: 'another', keys: [], plain: [] } }), skin(3, { look: { what: 'another', keys: [], plain: [] }, locked: true })], drafts: [draft(4), { ...draft(5), locked: true }] });
  await until(() => focusOn(button('continue', 4)), 'the lines');
  await visit('a companion with skins of one’s own, unfinished and old ones', page);
  skins.noMore = () => ({ code: 'too-many', text: t('made.skin.no.too-many', { name: longest(), n: 12 }) });
  shows({ skins: [worn] });
  await visit('no more skins of one’s own', page);
  // what doesn't work is said in the line
  skins.remove = refusing('made.skin.no.no-undo', 'not-deleted', { name: longest() });
  await pressed(button('delete'), () => one('.look-body .draft-name').textContent.includes(t('made.skin.no.no-undo', { name: longest() })), 'why it isn’t deleted');
  await visit('a skin that isn’t deleted', page);
  skins.remove = refusing('made.no.not-deleted', 'no-undo');
  await pressed(button('delete'), () => focusOn(button('forgood')), 'the question');
  await visit('whether a skin goes for good', page);
  await pressed(button('cancel'), () => focusOn(button('delete')));
  skins.remove = async () => { shows({}); return { id: worn.id, rev: 1 }; };
  await pressed(button('delete'), () => focusOn(button('undo')), 'the Undo');
  await visit('a skin that was deleted', page);
  back();
  panel.refresh();
  await until(() => !focusOn('skins:make').hasAttribute('aria-disabled'), 'room for one more');
  // what is said above the menu, each with the skin's name before it
  for (const key of Object.keys(STRINGS).filter(key => key.startsWith('made.skin.') && !/\.(make|list|wears|saved|yes|ask)$/.test(key))) {
    skins.open = refusing(key, 'failed', { name: longest(), skin: longest(), n: 12 });
    await pressed('skins:make', () => one('.notice'), 'the message');
    await visit(`about a skin: ${key}`, () => one('.notices'));
    await pressed('notice:0', () => !one('.notice'), 'the end of the message');
  }
  back();
  // its editor, and "Recently deleted"
  await pressed(button('change'), () => one('.ed-paper'), 'the editor');
  await visit('coloring a skin');
  await pressed('back', () => !one('.companion-maker'));
  await had.remove('bit', worn.id);
  runtime.setCompanion('bit', { skin: 'original' });
  await pressed('makeentry', () => focusOn('made:bin'), '“Recently deleted”');
  if (!focusOn('made:bin').closest('details').open) focusOn('made:bin').click();
  await until(() => all('.bin .draft').some(row => row.textContent.includes(t('editor.skin.title', { name: 'Bit' }))), 'the skin among them');
  await visit('a deleted skin of one’s own', page);
}

// ---------- whether it notices ----------
// Each kind of trouble, made in a language where there is none: one text four times as long, or another one, or a
// button moved. It has to be found, by the text it is about.
async function notices(what, kind, key, change, root = page) {
  await language('de');
  const text = own.find(([k]) => k === key)[1], ofKind = () => [...look(root()), ...strangers(root())].filter(p => p.kind === kind);
  const before = ofKind(), mend = change(text);
  panel.refresh();
  await frames();
  await frames();
  const after = ofKind().filter(p => p.text.startsWith(text) || p.text === mend.text);
  mend();
  check(`it notices ${what}`, before.length ? `there without it: ${before[0].text} ${before[0].says}` : after.length ? `“${after[0].text.slice(0, 40)}” ${after[0].says}` : 'noticed nothing', !before.length && after.length);
}
const says = (key, other) => text => { const now = other ?? Array(4).fill(text).join(' '); addTexts('de', { [key]: now }); return Object.assign(() => addTexts('de', { [key]: text }), { text: now }); };
const styled = rule => () => { const sheet = Object.assign(document.createElement('style'), { textContent: rule }); document.head.append(sheet); return () => sheet.remove(); };
async function trouble() {
  await size(...SMALLEST);
  await bars(barsNow = false);
  await language('de');
  await press(focusOn('makeentry'), () => one('.make') !== null);
  await notices('a text that is cut off', 'cut', 'menu.appSettingsSub', says('menu.appSettingsSub'), side);
  await notices('a text that sticks out of its card', 'out', 'menu.made.choose', says('menu.made.choose'));
  await notices('a control that lies over a text', 'over', 'menu.made.choose', styled('.drop .btn { margin-top: -30px; }'));
  await notices('a title that breaks', 'lines', 'menu.made.drop', says('menu.made.drop'));
  await notices('a key in place of a text', 'key', 'menu.made.choose', says('menu.made.choose', 'made.choose'));
  await notices('a text that is still English', 'english', 'menu.made.choose', says('menu.made.choose', STRINGS['made.choose']));
}

// ---------- all of it ----------
const codes = Object.keys(LANGUAGES), earlier = new Map();     // code -> what was found before the Mac was asked
try {
  runtime.setPreference('panel.list', 'list');
  const own = [await come('gardener', 'Nova.png'), await come('soot', 'Zuzu.png')];
  for (const next of codes) {
    await language(next);
    await beforeAccess();
    earlier.set(next, found);
  }
  focusOn('lang:de').closest('.main').querySelector('.access-row button').click();
  for (const next of codes) {
    await language(next);
    let ended = null;
    try { await tour(own); } catch (error) { ended = error?.message || String(error); }
    WAYS.forEach(({ size: [width], bars }, i) => {
      const lines = [...new Map([...earlier.get(next)[i], ...found[i]])].map(([line, where]) => `${line} [${where}]`);
      if (ended) lines.unshift(`it ended early: ${ended}`);
      check(`${next}, ${width} px${bars ? ', scroll bars' : ''}`, lines.length ? `${lines.length}\n         ${lines.join('\n         ')}` : 'everything fits', !lines.length);
    });
    if (ended) break;
  }
  await trouble();
} catch (error) { check('the menu', error?.stack || error, false); }
check('no errors in the page', app.errors.join('; ') || 'none', !app.errors.length);
// Of these all have to be there, so that a new one is shown above too. (Only heard: what the last change did.)
// (Or only where nobody can color one or pick an app, which the app's menu always offers.)
// (Or on a button for a tenth of a second, and what is said when one that can be copied can't: in the line above the menu, where
// longer ones are looked at.)
const HEARD = ['apps.count', 'apps.came', 'made.addedMany', 'made.eyesNone', 'made.eyesAt', 'made.changed', 'made.mySkin', 'made.fileSaved', 'made.fileSent', 'made.isBack', 'made.bin.backOne', 'made.skin.list', 'made.skin.wears', 'made.skin.saved', 'recolor.its', 'recolor.nth'], ELSEWHERE = ['made.entrySub', 'made.about', 'made.entrySubBoth', 'made.aboutBoth', 'made.entrySubApps', 'made.aboutApps', 'made.dropNowSub'], BRIEF = ['made.copying', 'made.noCopy'], texts = [...looked];
// (What is said of somebody's own skins counts where the app's page brings them.)
const hasSkins = (await (await fetch('/app/settings.js')).text()).includes('/own-skins.js');
const formsOf = text => (typeof text === 'object' ? Object.values(text) : [text]);   // (a counted one: any of its forms)
const missed = Object.keys(STRINGS).filter(key => /^(made\.|apps\.|recolor\.|stopped|closing\.|access\.|paused)/.test(key) && ![...HEARD, ...ELSEWHERE, ...BRIEF].includes(key) && (hasSkins || !key.startsWith('made.skin.')) && !formsOf(STRINGS[key]).some(form => texts.some(text => formOf(plain(form), '').test(text))));
check('all of them were looked at', missed.join(', ') || 'yes', !missed.length);
return JSON.stringify(results);
