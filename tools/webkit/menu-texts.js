// Runs inside the app's settings window (tools/check-menu.mjs, settings.js): in every language, at the window's
// smallest size and its usual one, with scroll bars that take room and without, goes through what the menu can show
// and looks at every text there. Is it cut off, does it stick out of its card or lie over something else, does a title
// or a button take more lines than it has, is it a text at all, and in this language. What it looks at is drawn by the
// page itself.
// Returns a JSON list of { what, saw, ok }.
const { one, all, frames, focusOn, words, press, size, bars, speak, onScreen, openPage } = window.steps;
const { LANGUAGES, addTexts } = await import('/engine/i18n.js'), { STRINGS, t } = await import('/ui/strings.js');
const { encodePng } = await import('/maker/skin/index.js'), { TEST_SKINS } = await import('/tools/skin/test-skins.mjs');
const SMALLEST = [760, 520], USUAL = [1040, 744];               // desktop/src-tauri/src/panel.rs
// Each differs from the one before in one thing, and so does the way back.
const WAYS = [[SMALLEST, true], [SMALLEST, false], [USUAL, false], [USUAL, true]].map(([size, bars]) => ({ size, bars }));
const { config, made } = window.__companions, app = window.app, companions = runtime.inspect.all;
const results = [];
const check = (what, saw, ok) => results.push({ what, saw: String(saw), ok: Boolean(ok) });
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
const NAMES = new Set([...Object.values(LANGUAGES), 'W'.repeat(24), 'Nova', 'Zuzu', 'Notes', 'Firefox', 'Discord']), isName = text => NAMES.has(text) || /^\S+\.(png|json)$/.test(text);
const KEYS = new Set(ENGLISH.flatMap(([key]) => [key, key.replace(/^menu\./, '')]).filter(key => key.includes('.')));

// ---------- looking at what is there ----------
const SIDEWAYS = '.strip, .index-in';                          // rows that scroll sideways on purpose
const TITLES = '.hero.app h1, h2, .group h3 > span, .drop-title, .pop-title, .ctitle, .appentry b, .appentry small, .brand > span, .kicker, .where summary span, .eyes-open span, .access-title > span, .drop-here b';
const TABS = '[role="radio"], .index button, .bulk button, .undo, .show, .chute';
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
    node => (node.nodeType === 1 && (node.matches('.said, [hidden], svg, canvas') || !node.getClientRects().length) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT));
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
      if (s.display === 'inline') continue;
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
  for (const [which, most] of [[TITLES, 1], [TABS, 1], ['button:not(.foe)', 2], ['.foe', 4]]) for (const node of root.querySelectorAll(which)) {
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
    node => (node.nodeType === 1 && (node.matches('.said') || !node.getClientRects().length) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT));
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
    for (const pane of all('.main, .list')) pane.scrollTop = 0;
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
const refused = which => ({ refused: { code: which, text: t(`made.no.${which}`) } });
const page = () => one('.main'), side = () => one('.side');
const { addSkin, useFile, change, remove, restore, get } = made;

// The Mac asks before the app may look at the screen, once: afterwards the row says where that is switched on.
async function beforeAccess() {
  panel.openApp('places');
  await until(() => focusOn('lang:de') && one('.access-row'), 'App settings');
  await visit('App settings, before the Mac was asked', page);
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
  await until(() => !focusOn('place:icons'), 'the places going away');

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
    panel.takeFiles(batch.map(name => new File(['-'], `${name}.png`)));
    if (batch === batches[0]) {
      await until(() => one('.make[aria-busy]'), 'opening');
      await visit('files being opened', page);
      open();
    }
    await until(() => !one('.make[aria-busy]') && all('.answer-file').some(file => file.textContent.startsWith(batch[1])), 'the answers');
    await visit('answers to files', page);
  }
  made.addSkin = addSkin;

  // one of a person's own: every part of its card, then what stands under its switch
  await openPage(zuzu);
  await until(() => one('.eyes-face'), 'the eyes, which are not clear');
  made.change = async () => refused('no-picture');
  made.useFile = async () => ({ unsure: true });
  await pressed('made:arms:wide', () => all('.main .note').length === 1);
  focusOn('made:other').click();
  const other = one('input[data-files="other"]'), file = new DataTransfer();
  file.items.add(new File(['-'], 'other.png'));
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
  made.get = id => ({ ...get(id), locked: true });
  panel.refresh();
  await until(() => !focusOn('made:name'), 'a page that can’t be changed');
  await visit('Nova, from a newer version', page);
  made.get = get;
  panel.refresh();

  // everyone paused, and what the window has to say above the page
  runtime.setOptions({ alive: false });
  app.tell({ type: 'paused', on: true });
  app.fail.set_on_screen = 'list-not-saved';
  await until(() => focusOn('made:resume') && one('.notice'), 'the pause');
  focusOn('onscreen:bit').click();
  await until(() => all('.notice').length === 2, 'the list not being saved');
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

  // closing while something isn't saved: each of the reasons
  const closing = async (what, over) => {
    app.tell({ type: 'closing', ticket: 1 });
    await until(() => one('.notice')?.textContent.includes(t('closing.again')), what);
    await visit(`closing, ${what}`);
    over();
    await until(() => !one('.notice'), 'the end of that message');
  };
  const late = command => { let answer; app.wait[command] = new Promise(done => { answer = done; }); return () => { delete app.wait[command]; answer(); }; };
  app.fail.store_set = 'write-failed';
  runtime.setCompanion('bit', { size: 1 });
  await closing('a setting couldn’t be saved', () => focusOn('notice:0').click());
  delete app.fail.store_set;
  const settingsCome = late('store_set');
  runtime.setCompanion('bit', { size: 0 });
  await closing('settings on their way', settingsCome);
  const itComes = late('made_save');
  focusOn('made:arms:wide').click();
  await closing('a companion on its way', itComes);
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
const HEARD = ['made.addedMany', 'made.eyesNone', 'made.eyesAt', 'made.changed', 'made.mySkin'], texts = [...looked];
const missed = Object.keys(STRINGS).filter(key => /^(made\.|stopped|closing\.|access\.|paused)/.test(key) && !HEARD.includes(key) && !texts.some(text => formOf(plain(STRINGS[key]), '').test(text)));
check('all of them were looked at', missed.join(', ') || 'yes', !missed.length);
return JSON.stringify(results);
