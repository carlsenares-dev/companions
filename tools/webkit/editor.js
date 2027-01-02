// Runs inside editor.html (tools/check-editor.mjs): the editor as somebody uses it, with a mouse, a finger and the
// keyboard. Gives a JSON list of { what, ok, ...what was seen }. ?part=colors&part=sizes: only those parts.
import { createSquares, GREEN, HIGH, WIDE } from '/tools/lib/squares.js';
import { createGrid } from '/maker/editor/canvas.js';
import { STARTER } from '/maker/editor/colors.js';
import { textsWith } from '/maker/editor/kit.js';
import { createScreen } from '/maker/editor/screen.js';
import { emptySource, paint } from '/maker/source.js';
import { ownParts } from './own-moves.js';
import { playParts } from './play-editor.js';
import { hatParts } from './hat-editor.js';
import { skinParts } from './skin-editor.js';
import { readPicture } from './read-canvas.js';

const results = [], place = document.getElementById('place');
const pause = ms => new Promise(done => setTimeout(done, ms));
const frame = async () => { const mine = [performance.now()]; waits.add(mine); await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))); waits.delete(mine); };
// Every few seconds check-editor.mjs hears where this is and how long it has waited for a frame, and tells it when no result comes.
const waits = new Set();
let where = 'the start';
const at = what => { where = what; };
function tellWhere() {
  const [since] = [...waits][0] ?? [];
  fetch('/at', { method: 'POST', body: `${where}${since === undefined ? '' : `, waiting for a frame for ${Math.round((performance.now() - since) / 1000)} s`}` }).catch(() => {});
}
const until = async (done, ms = 8000) => { const end = performance.now() + ms; while (!done() && performance.now() < end) await pause(20); return !!done(); };
const check = (what, ok, seen = {}) => results.push({ what, ok: !!ok, ...seen });
const BLUE = '#3db4f5', RED = '#e5484d', DARK = '#1b2a40';

// A real mouse, and in Chrome real fingers and keys (check-editor.mjs: hand): the browser itself makes the events of them.
const mouse = window.webkit?.messageHandlers?.mouse, ask = what => (mouse ? mouse.postMessage(what) : fetch('/hand', { method: 'POST', body: JSON.stringify(what) }).then(({ ok }) => { if (!ok) throw new Error('no hand'); }));
const hand = async (type, { x, y }) => { await ask({ type, x, y }); await pause(30); await frame(); };
async function pressOn(el) { const b = el.getBoundingClientRect(), spot = { x: b.left + b.width / 2, y: b.top + b.height / 2 }; await hand('down', spot); await hand('up', spot); }

const still = new Set();                                       // the editors that are open

// An editor in the page, and hands for it. host: what onChange gives back. create: another editor than a companion's.
function open({ size = [1040, 782], double = false, host = async () => {}, create = createEditor, ...options } = {}) {
  const large = double && new CSSStyleSheet();
  if (double) {
    large.replaceSync('#place .companion-editor { --text: 28px; --text-mid: 26px; --text-small: 24px; --text-bar: 27px; --text-detail: 25px; --text-question: 44px; --text-caption: 23px; --text-tiny: 22px; }');
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, large];
  }
  Object.assign(place.style, { width: `${size[0]}px`, height: `${size[1]}px` });
  const told = [], done = [];
  let outs = 0;
  const editor = create(place, { check: checkDesign, onChange: (source, name) => { told.push({ source, name }); return host(source, name); }, onDone: got => done.push(got), onBack: () => { outs++; }, ...options });
  const one = selector => place.querySelector(selector), all = selector => [...place.querySelectorAll(selector)], paper = () => one('.ed-paper');
  const at = ([c, r]) => { const b = paper().getBoundingClientRect(), sq = parseFloat(paper().style.getPropertyValue('--sq')); return { clientX: b.left + (c + 0.5) * sq, clientY: b.top + (r + 0.5) * sq }; };
  const send = (type, square, { id = 1, pointer = 'mouse', button = type === 'pointermove' ? -1 : 0, buttons = type === 'pointerup' ? 0 : 1, primary = true, alt = false, spot = at(square) } = {}) =>
    paper().dispatchEvent(new PointerEvent(type, { ...spot, pointerId: id, pointerType: pointer, button, buttons, isPrimary: primary, altKey: alt, bubbles: true, cancelable: true }));
  const me = {
    editor, told, done, one, all, paper, send, at, outs: () => outs, now: () => editor.now(), art: (view = 'front') => editor.now().source[view].art, on: () => place.getRootNode().activeElement,
    async stroke(squares, more) { send('pointerdown', squares[0], more); for (const square of squares.slice(1)) send('pointermove', square, more); send('pointerup', squares.at(-1), more); await frame(); },
    async click(what) {
      const el = typeof what === 'string' ? one(what) : what;
      if (!el) throw new Error(`nothing at ${what}`);
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const b = el.getBoundingClientRect(), there = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      if (!el.contains(there)) throw new Error(`a click on ${what} meets ${there?.outerHTML.slice(0, 60)}`);
      el.click(); await frame();
    },
    async key(key, more = {}) { (el => el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, composed: true, ...more })))(place.contains(document.activeElement) ? document.activeElement : paper()); await frame(); },
    async start(kind = 'legs', n = 16) { await this.click(`[data-focus="start:size:${n}"]`); await this.click('[data-focus="start:empty"]'); if (kind !== 'legs') { await this.click(`[data-focus="kind:${kind}"]`); paper().focus(); } },
    // The templates, once their button is pressed.
    async templates() { if (one('[data-focus="start:templates"]').getAttribute('aria-expanded') !== 'true') await this.click('[data-focus="start:templates"]'); await until(() => one('[data-shape]')); },
    color: async hex => { if (!one(`[data-color="${hex}"]`)?.classList.contains('on')) await me.click(`[data-color="${hex}"]`); },
    companion: () => one('iframe')?.contentWindow.document && place.querySelector('iframe'),
    close() { still.delete(me); editor.destroy(); if (double) document.adoptedStyleSheets = document.adoptedStyleSheets.filter(sheet => sheet !== large); },
  };
  still.add(me);
  return me;
}
// Someone with two legs, two eyes and arms, on 16 squares.
const FIGURE = ['................', '................', '................', '.....BBBBBB.....', '....BBBBBBBB....', '....BKBBBBKB....', '....BKBBBBKB....', '....BBBBBBBB....', '....BBBBBBBB....', '....BBBBBBBB....', '....BB....BB....', '....BB....BB....', '....BB....BB....', '................', '................', '................'];
async function figure(me, more) {
  await me.color(BLUE);
  await me.stroke([[5, 3], [7, 3]], more);
  for (let r = 4; r < 10; r++) await me.stroke([[4, r], [7, r]], more);
  await me.stroke([[4, 10], [4, 12], [5, 12], [5, 10]], more);
  await me.color(DARK);
  await me.stroke([[5, 5], [5, 6]], more);
}
// A drawing of those letters, with nothing said about it.
function lettersSource(rows, front = {}) {
  const auto = { how: 'auto', boxes: [] };
  return { plan: 'free', by: 1, kind: rows.length > 10 ? 'legs' : 'noLegs', colors: { B: BLUE, K: DARK }, front: { art: rows, eyes: auto, legs: rows.length > 10 ? auto : { how: 'none' }, arms: auto, hanging: { how: 'none' }, ...front }, side: { from: 'front' }, picks: {} };
}
const lettersOf = (source, view = 'front') => source[view].art.map(row => row.replace(/[^.]/g, ch => ({ [BLUE]: 'B', [DARK]: 'K', [RED]: 'R' })[source.colors[ch].toLowerCase()] ?? '?'));
const letters = (me, view) => lettersOf(me.now().source, view);
const same = (a, b) => a.join('\n') === b.join('\n');
const painted = me => letters(me).join('').replace(/\./g, '').length;
const ready = me => until(() => me.one('.ed-cover').hidden && !me.one('[data-focus="play:sleep"]').hasAttribute('aria-disabled'), 15000);
// What the grid's canvas has in the middle of a square: "r,g,b", or "" for nothing. (It doesn't ask the editor for the
// drawing: that would end what is open.)
const seen = (me, [c, r]) => { const canvas = me.one('.ed-squares'), k = canvas.width / Math.round(me.paper().clientWidth / parseFloat(me.paper().style.getPropertyValue('--sq'))), [red, green, blue, a] = canvas.getContext('2d').getImageData(Math.floor((c + 0.5) * k), Math.floor((r + 0.5) * k), 1, 1).data; return a ? `${red},${green},${blue}` : ''; };
// A button whose words only a screen reader has (one pixel wide), and with no picture that says it instead.
const isBlank = el => !!el.textContent.trim() && !el.querySelector('.ic, svg, canvas, img') && ![el, ...el.querySelectorAll('*')].some(one => [...one.childNodes].some(node => node.nodeType === 3 && node.data.trim()) && one.getBoundingClientRect().width > 1);
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join();
const drawingOf = me => readPicture(me.one('.ed-squares'));
// Where the grid shows something else than it did then: the first few squares, with both colors.
const gridOf = me => { const canvas = me.one('.ed-squares'), { width, height } = canvas; return { width, height, square: width / Math.round(me.paper().clientWidth / parseFloat(me.paper().style.getPropertyValue('--sq'))), data: canvas.getContext('2d').getImageData(0, 0, width, height).data }; };
// The color in the middle of each square, however large the squares are.
function middles({ width, height, square, data }) {
  const all = [];
  for (let y = square / 2; y < height; y += square) for (let x = square / 2; x < width; x += square) { const i = 4 * (Math.floor(y) * width + Math.floor(x)); all.push([...data.slice(i, i + 4)].join()); }
  return all;
}
function changedSince(me, then) {
  const now = gridOf(me), found = new Map(), { width, height, square } = now;
  if (width !== then.width || height !== then.height) return { was: `${then.width}x${then.height}`, is: `${width}x${height}` };
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = 4 * (y * width + x), key = `${Math.floor(x / square)},${Math.floor(y / square)}`;
    if (!found.has(key) && [0, 1, 2, 3].some(n => now.data[i + n] !== then.data[i + n])) found.set(key, [then, now].map(({ data }) => [...data.slice(i, i + 4)].join()));
  }
  return { squares: found.size, first: Object.fromEntries([...found].slice(0, 6)) };
}

// The smallest editor on the screen they all have: a list of squares and colors, and no companion (tools/lib/squares.js).
function createOther(root, { onChange, onDone, onBack }) {
  const t = textsWith(), screen = createScreen(root, {
    t: (key, vars) => ({ part: 'A part', none: 'Nothing is colored.' })[key] ?? t(key, vars), check: async design => ({ design }), others: () => [], onBack, tools: { part: 'A', pencil: 'B', eraser: 'E', fill: 'G', picker: 'I' },
    now: () => work.now(), typing: text => work.typing(text), undo: () => work.undo(), can: () => work.can(), onStep: about => onChange(about, about.name), onUse: (design, about) => onDone({ design, about }),
    design: about => ({ colors: about.colors }), reason: about => (about.colors.some(Boolean) ? null : 'Nothing is colored.'), knows: () => true, show(about) { parts.preview.hold(`shown: ${about.colors.filter(Boolean).length}`); },
    draw() {
      const colors = (work.trial() ?? work.now()).colors, all = [...new Set(colors)].filter(Boolean), art = Array.from({ length: HIGH }, (_, r) => colors.slice(r * WIDE, (r + 1) * WIDE).map(color => (color ? 'ABCDEFGH'[all.indexOf(color)] : '.')).join(''));
      parts.grid.show({ key: 'squares', art, colors: Object.fromEntries(all.map((color, i) => ['ABCDEFGH'[i], color])), label: 'squares' });
      const held = hand.held();
      if (held) parts.grid.hold(held.squares, held.color);
    },
    line() { parts.top.replaceChildren(...screen.choices() ?? ['a part']); }, beside() {}, describe: String, locked: () => null, hat() {}, escape: () => false, keys: () => false,
  }), { work, hand } = createSquares({ kept: screen.tell, changed: screen.changed, release: screen.release }), parts = screen.begin(work);
  screen.changed(); screen.focus();
  return { now() { work.settle(); return work.now(); }, destroy: screen.destroy };
}

async function along(me, selector) {
  const editor = me.one('.companion-editor'), was = editor.dir;
  for (const dir of ['ltr', 'rtl']) {
    editor.dir = dir;
    const [first, second] = me.all(selector);
    first.focus();
    const x = first.getBoundingClientRect().left;
    await me.key(dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight');
    const by = me.on().getBoundingClientRect().left - x;
    check('the arrow goes to the next choice in its direction', me.on().dataset.focus === second.dataset.focus && (dir === 'rtl' ? by < 0 : by > 0), { selector, dir, by });
    await me.key(dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft');
  }
  editor.dir = was;
}

const PARTS = {
  // From the first question to a companion that moves.
  async mouse() {
    const me = open();
    check('it begins with the question, and nothing is told yet', me.one('.ed-start') && me.now().source === null && !me.told.length && me.one('[data-focus="use"]').getAttribute('aria-disabled') === 'true');
    await me.start('legs', 16);
    check('the grid is there, empty, 16 squares wide', !me.one('.ed-start') && me.art().length === 16 && !me.one('.ed-cover').hidden && me.one('.ed-cover').textContent === 'Color a few squares and it starts to move', { said: me.one('.ed-cover').textContent });
    me.send('pointerdown', [4, 4]); me.send('pointermove', [7, 4]);
    const during = { told: me.told.length, seen: seen(me, [6, 4]), other: seen(me, [9, 4]) };
    me.send('pointerup', [7, 4]); await frame();
    check('a stroke is seen at once, both halves of it, and kept when it ends', !during.told && during.seen === '61,180,245' && during.other === '61,180,245' && painted(me) === 8 && me.told.length === 1, { ...during, after: painted(me), told: me.told.length });
    await figure(me);
    check('what was drawn is what is kept', same(letters(me), FIGURE), { art: letters(me).join('/') });
    check('it moves beside the grid', await ready(me));
    const steps = me.told.length;
    await me.click('[data-focus="play:sleep"]');
    check('Sleep is played when asked', await until(() => me.one('[data-focus="play:sleep"]').getAttribute('aria-pressed') === 'true'));
    await me.click('[data-focus="hat"]');
    check('looking at it is no change of it', me.told.length === steps);
    await until(() => me.one('.ed-state').textContent === 'Draft kept');
    check('the draft is kept', me.one('.ed-state').textContent === 'Draft kept', { said: me.one('.ed-state').textContent });
    await me.click('[data-focus="use"]');
    await until(() => me.done.length);
    const [got] = me.done;
    check('“Use it” hands over the design with what it was made of', got?.source === me.now().source && got.design.body.art.length > 5 && got.design.body.legs.cols.length === 2, { legs: got?.design.body.legs });
    me.one('[data-focus="back"]').click();
    check('Back goes out', me.outs() === 1);
    me.close();
  },

  // A template to start from: its picture is what a press on it begins with, it moves at once, and one step back asks again.
  async shapes() {
    const phone = open({ size: [360, 600], double: true });
    await phone.templates();
    const outside = phone.all('.ed-start button').filter(el => {
      const b = el.getBoundingClientRect();
      return b.left < 0 || b.right > 360;
    }).map(el => el.dataset.focus);
    check('the first question fits across at double text', !outside.length && ['.ed-start', '.ed-body'].every(sel => phone.one(sel).scrollWidth <= phone.one(sel).clientWidth), { outside });
    for (const way of ['picture', 'companion']) {
      await phone.click(`[data-focus="start:from:${way}"]`);
      const back = phone.all('.ed-back span:not(.ic)');
      check('Back has its name on the narrow page, too', back.length === 1 && back.every(el => el.textContent === 'Back' && getComputedStyle(el).display !== 'none'), { way });
      await phone.key('Escape');
    }
    phone.close();
    const shapes = Object.entries(await (await fetch('/maker/shapes.json')).json()), me = open(), bad = [], plain = new Set();
    check('at the start there is an empty square and no template', !!me.one('[data-focus="start:empty"]') && !me.all('[data-shape]').some(el => el.checkVisibility()));
    await me.templates();
    check('all of them are there once their button is pressed', me.all('[data-shape]').map(el => el.dataset.shape).join() === shapes.map(([id]) => id).join(), { shapes: me.all('[data-shape]').map(el => el.dataset.shape) });
    const field = me.one('.ed-name'); field.value = 'Bobby'; field.dispatchEvent(new Event('input', { bubbles: true }));
    for (const [id, source] of shapes) {
      // Its picture, square by square, in the plain color of a template.
      const canvas = me.one(`[data-shape="${id}"] canvas`), art = source.front.art.filter(row => /[^.]/.test(row)), left = Math.min(...art.map(row => row.search(/[^.]/))), wide = Math.max(...art.map(row => row.replace(/\.+$/, '').length)) - left;
      const k = canvas.width / wide, { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
      const shown = art.map((row, r) => Array.from({ length: wide }, (_, c) => { const at = 4 * (Math.floor((r + 0.5) * k) * canvas.width + Math.floor((c + 0.5) * k)); return data[at + 3] ? `#${[0, 1, 2].map(i => data[at + i].toString(16).padStart(2, '0')).join('')}` : ''; }).join());
      await me.click(`[data-shape="${id}"]`);
      const { names, ...drawn } = me.now().source, { colors } = drawn;           // (each of its colors has a name of its own from here on)
      if (!same(shown, art.map(row => [...row.slice(left, left + wide)].map(ch => colors[ch] ?? '').join()))) bad.push(`${id}: another picture`);
      plain.add(colors.A);
      if (JSON.stringify({ ...drawn, colors: source.colors }) !== JSON.stringify(source) || Object.keys(names).sort().join() !== Object.keys(source.colors).sort().join()) bad.push(`${id}: another drawing`);
      if (!await ready(me) || me.one('[data-focus="use"]').hasAttribute('aria-disabled')) bad.push(`${id}: it doesn’t move`);
      await me.click('[data-focus="undo"]');
      if (!me.one('.ed-start') || me.paper() || me.now().source !== null || me.now().name !== 'Bobby' || !await until(() => me.one(`[data-shape="${id}"]`) && me.on() === me.one(`[data-shape="${id}"]`))) bad.push(`${id}: one step back isn’t the first question, on that one`);
    }
    check('one press on the picture of any of them begins with just that, it moves, and one step back is the first question again', !bad.length && !me.told.length && plain.size === 1, { bad, told: me.told.length, plain: [...plain] });
    await me.click('[data-shape]');
    const { source } = me.now();
    await me.stroke([[9, 1]]);
    await me.key('z', { metaKey: true }); await me.key('z', { metaKey: true });
    check('once something was colored, undoing ends at the shape, so that it can be done again', me.now().source === source && me.one('[data-focus="undo"]').disabled && !me.one('[data-focus="redo"]').disabled);
    me.close();
    // A copy of one of ours brings a name, for a field in which there is none.
    const two = open(), called = () => [two.one('.ed-name').value, two.now().name].join(), names = [], copy = async () => { await until(() => two.one('[data-focus="ours:start"]:not([aria-disabled])')); await two.click('[data-focus="ours:start"]'); await until(() => two.paper()); names.push(called()); await two.click('[data-focus="undo"]'); names.push(called()); };
    await two.click('[data-focus="start:from:companion"]'); await until(() => two.one('[data-focus="ours:bit"]')); await two.click('[data-focus="ours:bit"]');
    await copy();
    const own = two.one('.ed-name'); own.value = 'Zed'; own.dispatchEvent(new Event('input', { bubbles: true }));
    await copy();
    check('a copy brings its name, but not over one that somebody typed, and one step back the field is as it was', names.join(' ') === 'My Bit,My Bit , Zed,Zed Zed,Zed', { names });
    two.close();
  },

  // Its eyes: asked for, clicked, and then it blinks.
  async eyes() {
    const bare = { ...lettersSource(FIGURE), kind: 'legs' }, me = open({ source: bare }), line = () => me.one('.ed-preview > .ed-words').textContent, top = () => me.one('.ed-top .ed-words, .ed-top .ed-hint')?.textContent, eyes = () => me.now().source.front.eyes;
    await ready(me);
    check('without eyes one line says so', line() === 'It can’t blink yet.', { said: line() });
    const heard = [], asks = () => me.one('[data-focus="known:eyes:click"]')?.getAttribute('aria-pressed') === 'true';
    me.one('iframe').contentWindow.addEventListener('message', ({ data }) => heard.push(data.type));
    const before = me.now().source;
    await me.click('[data-focus="known:eyes"]');
    check('their row asks for them by itself, and nothing else does', asks() && top() === 'Click its eyes.' && !me.one('.ed-preview > .ed-words .btn'), { said: top() });
    await me.stroke([[7, 8]]);
    check('a click beside them says so and changes nothing', top() === 'That isn’t an eye.' && me.now().source === before, { said: top() });
    await me.stroke([[5, 5], [8, 8]]);
    check('neither does dragging, and it still asks for them', top() === 'That isn’t an eye.' && me.now().source === before && asks(), { said: top() });
    for (const pointer of ['mouse', 'touch']) for (const last of [[4, 5], [5, 7], [6, 6]]) await me.stroke([[5, 5], last], { pointer });
    me.send('pointerdown', [5, 5]); me.send('pointerup', [6, 5]); await frame();
    check('nor does a press that begins on an eye and ends beside it, with a finger neither', top() === 'That isn’t an eye.' && me.now().source === before && asks(), { said: top(), eyes: eyes() });
    await me.stroke([[5, 5]]);
    check('a click on one takes both, with frames around them, as one step', String(eyes().boxes) === '5,5,5,6,10,5,10,6' && me.all('.ed-mark').length === 2 && me.told.length === 1, { eyes: eyes(), marks: me.all('.ed-mark').length });
    check('then it blinks, once', await until(() => heard.includes('blink'), 6000) && heard.filter(type => type === 'blink').length === 1 && line() === '', { heard, said: line() });
    await me.stroke([[2, 2]]);
    check('and clicks color again, without frames', painted(me) === before.front.art.join('').replace(/\./g, '').length + 2 && !me.all('.ed-mark').length, { painted: painted(me), marks: me.all('.ed-mark').length });
    await me.key('z', { metaKey: true }); await me.key('z', { metaKey: true });
    check('two steps back there are none again', me.now().source === before && line() === 'It can’t blink yet.');
    await me.click('[data-focus="known:eyes"]'); await me.key('Escape'); await me.stroke([[5, 5]]);
    check('Escape ends asking for them', !eyes().boxes.length && me.told.length === 5, { eyes: eyes(), told: me.told.length });
    if (!me.one('[data-focus="known:eyes:none"]')) await me.click('[data-focus="known:eyes"]');
    await me.click('[data-focus="known:eyes:none"]');
    check('it has none, and the line is gone', eyes().how === 'none' && line() === '' && me.one('[data-focus="known:eyes"]').textContent === 'EyesNone', { row: me.one('[data-focus="known:eyes"]').textContent });
    me.close();
    // One whose other eye looks different: each is kept with its click.
    const one = open({ source: lettersSource(FIGURE.map(row => row.replace(/K(?=[^K]*$)/, 'B'))) }), its = () => one.now().source.front.eyes;
    await ready(one); await one.click('[data-focus="known:eyes"]'); await one.stroke([[5, 5]]);
    const more = one.one('[data-focus="known:eyes:click"]').getAttribute('aria-pressed'), first = String(its().boxes), was = one.now().source;
    check('one alone is kept with its click, framed, and it asks for the other one', first === '5,5,5,6' && one.all('.ed-mark').length === 1 && more === 'true', { first, more, eyes: its() });
    await one.stroke([[7, 8]]);
    check('a click on something else ends that, for one with a single eye', one.now().source === was && one.one('[data-focus="known:eyes:click"]').getAttribute('aria-pressed') === 'false' && !one.one('.ed-top .ed-words'), { eyes: its() });
    one.close();
  },

  // Frames around its arms, legs and eyes: with a mouse, a finger and the keyboard.
  async marks() {
    const me = open({ source: lettersSource(FIGURE, { eyes: { how: 'painted', boxes: [[5, 5, 5, 6], [10, 5, 10, 6]] } }) }), part = name => me.now().source.front[name], marks = () => me.all('.ed-mark'), row = name => me.one(`[data-focus="known:${name}"]`), art = me.now().source.front.art;
    await ready(me);
    check('no frames while somebody colors', !marks().length);
    await me.click(row('eyes'));
    marks()[0].focus();
    await me.key('ArrowRight');
    const eye = me.one('.ed-place .ed-said').textContent;
    await me.key('ArrowDown', { shiftKey: true });
    const taller = me.one('.ed-place .ed-said').textContent;
    check('it says where the eye went and how large it is now', eye === 'Eyes, column 7, row 6, 1 by 2.' && taller === 'Eyes, column 7, row 6, 1 by 3.', { eye, taller });
    await me.key('Escape');
    check('its row opens in its place, with frames around both', marks().length === 2 && row('eyes').getAttribute('aria-expanded') === 'true' && marks()[0].querySelector('b').textContent === 'Eyes', { marks: marks().length });
    await me.stroke([[5, 5], [6, 6]]);
    check('dragged, both move, as one step', String(part('eyes').boxes) === '6,6,6,7,9,6,9,7' && me.told.length === 1 && marks().length === 2, { eyes: part('eyes') });
    const edge = to => { const b = me.one('.ed-mark.on').getBoundingClientRect(); return { spot: { clientX: b.right + to, clientY: b.bottom + to } }; };
    me.send('pointerdown', null, edge(2)); me.send('pointermove', null, edge(2 + marks()[0].getBoundingClientRect().width)); me.send('pointerup', null, edge(0)); await frame();
    check('at its corner it gets larger, both do', String(part('eyes').boxes) !== '6,6,6,7,9,6,9,7' && part('eyes').boxes[0][2] === 7 && part('eyes').boxes[1][0] === 8, { eyes: part('eyes') });
    await me.key('z', { metaKey: true }); await me.key('z', { metaKey: true });
    await me.stroke([[5, 5], [5, 5.1]]);
    check('taken hold of and let go it changes nothing', me.told.length === 4 && String(part('eyes').boxes) === '5,5,5,6,10,5,10,6', { told: me.told.length });
    await me.click('.ed-mark-x');
    check('its × takes both away', part('eyes').how === 'none', { eyes: part('eyes') });
    await me.key('z', { metaKey: true });
    await me.click(row('arms')); await me.click('[data-focus="known:arms:frame"]');
    const steps = me.told.length;
    await me.stroke([[2, 5], [3, 5]]);
    check('around nothing there is no arm, and it says so', me.told.length === steps && me.one('.ed-top .ed-words').textContent === 'There’s nothing colored there.', { said: me.one('.ed-top .ed-words')?.textContent });
    await me.stroke([[4, 7], [4, 9]]);
    check('a frame around one arm is one around both', String(part('arms').boxes) === '4,7,4,9,11,7,11,9' && me.all('.ed-mark.turn').length === 2, { arms: part('arms') });
    me.one('.ed-mark.turn').focus();
    await me.key('ArrowDown');
    const joint = me.one('.ed-place .ed-said').textContent;
    check('the arm joint moves half a square from the middle of its square', joint === 'Arm joint at column 5, row 8.5.', { joint });
    await me.key('Escape');
    await me.stroke([[4, 7], [4, 8]]);
    check('an arm’s dot can be dragged, and the other one’s with it', part('arms').turn?.length === 2 && part('arms').turn[0][0] + part('arms').turn[1][0] === 2 * art[0].length && part('arms').turn[0][1] === part('arms').turn[1][1], { arms: part('arms') });
    const over = (el, down) => { const b = el.getBoundingClientRect(); me.send('pointermove', null, { buttons: 0, spot: { clientX: b.left + b.width / 2, clientY: b.top + b.height * down } }); return me.paper().title; };
    const hints = [me.one('.ed-known.open').textContent.includes('Drag the dot to where it turns.'), over(me.one('.ed-mark.turn'), 0.5), over(me.one('.ed-mark:not(.turn)'), 1)];
    check('the row says what the dot is for, and so does the pointer over it, over nothing else', String(hints) === 'true,Where it turns,', { hints });
    // A finger.
    await me.click('[data-focus="known:arms:frame"]');
    const finger = { pointer: 'touch' }, held = String(part('arms').boxes);
    await me.stroke([[4, 9], [5, 9]], finger);
    check('a finger moves it too', String(part('arms').boxes) !== held, { arms: part('arms') });
    await me.key('Escape'); await me.key('Escape'); await me.key('Escape');
    check('Escape closes one thing after the other', !marks().length && row('arms').getAttribute('aria-expanded') === 'false', { marks: marks().length });
    // The keyboard.
    await me.click(row('legs')); await me.click('[data-focus="known:legs:frame"]');
    me.paper().focus();
    const go = async (key, n, more) => { for (let i = 0; i < n; i++) await me.key(key, more); };
    await me.key('ArrowLeft'); await go('ArrowLeft', 16); await go('ArrowUp', 16); await go('ArrowRight', 4); await go('ArrowDown', 10); await me.key(' '); await go('ArrowRight', 1); await go('ArrowDown', 2); await me.key('Enter');
    check('two corners with the keyboard', String(part('legs').boxes) === '4,10,5,12,10,10,11,12' && part('legs').how === 'painted', { legs: part('legs') });
    const leg = me.one('.ed-mark'); leg.focus(); const told = me.told.length;
    await go('ArrowUp', 1); await go('ArrowRight', 1); const moving = { on: me.on() === leg, told: me.told.length - told };
    await me.key('Enter');
    check('the arrows move the one the keyboard is on, it stays there, and Enter keeps it as one step', moving.on && !moving.told && me.told.length === told + 1 && String(part('legs').boxes) === '5,9,6,11,9,9,10,11', { moving, legs: part('legs') });
    const before = leg.getBoundingClientRect();
    await go('ArrowRight', 1); await go('ArrowDown', 1, { shiftKey: true }); const larger = leg.getBoundingClientRect(); await me.key('Escape');
    check('with Shift they change its size, and Escape takes back all since it was taken', larger.height > before.height && larger.left > before.left && me.told.length === told + 1 && String(part('legs').boxes) === '5,9,6,11,9,9,10,11', { legs: part('legs') });
    await go('ArrowRight', 1); await go('ArrowDown', 1, { shiftKey: true }); await me.key('Enter');
    const both = String(part('legs').boxes); await me.key('z', { metaKey: true });
    check('moved and made larger, it is one step', both === '6,9,7,12,8,9,9,12' && me.told.length === told + 3 && String(part('legs').boxes) === '5,9,6,11,9,9,10,11', { both, told: me.told.length - told, legs: part('legs') });
    await me.key('Delete');
    check('Delete takes it away', part('legs').how === 'none', { legs: part('legs') });
    check('and no square has changed in all of this', same(me.now().source.front.art, art));
    me.close();
  },

  // Its mouth: found, framed, one at most, and in the side that is made from the front.
  async mouth() {
    const withMouth = FIGURE.map((row, r) => (r === 8 ? '....BBBKKBBB....' : row)), me = open({ source: lettersSource(withMouth, { eyes: { how: 'painted', boxes: [[5, 5, 5, 6], [10, 5, 10, 6]] } }) });
    const mouth = () => JSON.stringify(me.now().source.front.mouth), row = () => me.one('[data-focus="known:mouth"]'), marks = () => me.all('.ed-mark'), says = () => row().textContent, frame1 = () => me.one('[data-focus="known:mouth:frame"]');
    await ready(me);
    const unknown = says();
    await me.click(row());
    check('while nothing is known of it, its row says so, and the next press frames it', unknown.endsWith('Not known yet') && frame1().getAttribute('aria-pressed') === 'true', { unknown });
    await me.stroke([[6, 7], [9, 8]]);
    check('a frame around it is one mouth, in one step', mouth() === '[6,7,9,8]' && marks().length === 1 && marks()[0].querySelector('b').textContent === 'Mouth' && me.told.length === 1, { mouth: mouth(), marks: marks().length });
    await me.click(frame1());
    await me.stroke([[7, 9], [8, 8]]); await me.click(frame1()); await me.stroke([[7, 8], [8, 8.1]]);
    check('another one takes its place', mouth() === '[7,8,8,8]' && marks().length === 1, { mouth: mouth(), marks: marks().length });
    check('it is one alone: no switch for both sides', !me.one('[data-focus^="both:"]'));
    await me.click('[data-focus="view:side"]');
    const line = r => me.now().source.front.art[r].replace(/./g, (_, c) => ({ [rgb(BLUE)]: 'B', [rgb(DARK)]: 'K', '': '.' })[seen(me, [c, r])] ?? '?'), drawn = [5, 8].map(line), [left, right] = [drawn[0].indexOf('K'), drawn[0].lastIndexOf('K')], at = drawn[1].indexOf('KK');
    check('the side that is made from the front has all of it, between its eyes', await ready(me) && at >= left && at + 1 <= right && drawn[1].split('K').length === 3, { drawn });
    await me.click('[data-focus="view:front"]');
    if (!me.one('.ed-known.open[data-part="mouth"]')) await me.click(row());
    marks()[0].focus(); await me.key('Delete');
    check('taken away it has none, and says so', mouth() === '{"how":"none"}' && !marks().length && says().endsWith('None'), { mouth: mouth(), says: says() });
    await me.key('z', { metaKey: true });
    check('and Undo brings it back', mouth() === '[7,8,8,8]', { mouth: mouth() });
    check('no square has changed in all of this', same(letters(me), withMouth));
    // Two ready ones: they're colored on it.
    const kinds = me.all('.ed-known.open .ed-kindof').map(el => el.getAttribute('aria-label')), steps = me.told.length;
    await me.click('[data-focus="ready:mouth:open"]');
    check('a click on a ready one colors it on the body, in one step', kinds.join() === 'A mouth like a line,An open mouth' && mouth() === '[7,7,8,8]' && letters(me)[7] === '....BBBKKBBB....' && me.told.length === steps + 1 && says().endsWith('1 framed'), { kinds, mouth: mouth(), says: says() });
    me.close();
  },

  // Ready ones, and the line its hat sits on.
  async ready() {
    const me = open({ source: { ...lettersSource(FIGURE.map(row => row.replace(/K/g, 'B')).slice(0, 10)), kind: 'legs' } }), front = () => me.now().source.front, bad = [];
    await ready(me);
    for (const [part, kinds] of [['eyes', ['round', 'bead', 'dot', 'bar']], ['legs', ['thin2', 'thin4', 'block2', 'block4']], ['arms', ['thin', 'block']]]) {
      if (!me.one(`.ed-known.open[data-part="${part}"]`)) await me.click(`[data-focus="known:${part}"]`);
      for (const kind of kinds) {
        const steps = me.told.length;
        await me.click(`[data-focus="ready:${part}:${kind}"]`);
        if (front()[part].how !== 'added' || me.told.length !== steps + 1 || !me.all('.ed-mark.added').length || me.one(`[data-focus="ready:${part}:${kind}"]`).getAttribute('aria-pressed') !== 'true') bad.push(`${part} ${kind}`);
      }
      if (!await until(() => me.one(`[data-focus="known:${part}"]`).textContent.endsWith('Added'))) bad.push(`${part}: ${me.one(`[data-focus="known:${part}"]`).textContent}`);
    }
    check('eyes, legs and arms of every kind are added with one click each', !bad.length, { bad });
    await ready(me);
    const mark = me.one('.ed-mark'), row = front().arms.row, b = mark.getBoundingClientRect(), sq = parseFloat(me.paper().style.getPropertyValue('--sq')), spot = dy => ({ spot: { clientX: b.left + b.width / 2, clientY: b.top + b.height / 2 + dy } });
    me.send('pointerdown', null, spot(0)); me.send('pointermove', null, spot(sq)); me.send('pointerup', null, spot(sq)); await frame();
    check('they are dragged into place', front().arms.row === row + 1, { row: front().arms.row - row });
    await me.click('[data-focus="tint:arms"]');
    const code = me.one('.ed-code'); code.value = RED; code.dispatchEvent(new Event('input', { bubbles: true })); await me.click('[data-focus="chooser:done"]');
    check('and have a color of their own', front().arms.color === RED && !me.one('.ed-chooser') && me.one('.ed-known.open[data-part="arms"]'), { arms: front().arms });
    const line = () => me.one('.ed-mark.head');
    check('no line for the hat while it wears none', !line());
    await me.click('[data-focus="hat"]');
    const h = line().getBoundingClientRect(), over = dy => ({ spot: { clientX: h.left + h.width / 2, clientY: h.top + dy } });
    me.send('pointerdown', null, over(0)); me.send('pointermove', null, over(2 * sq)); me.send('pointerup', null, over(2 * sq)); await frame();
    const head = front().head;
    check('the line its hat sits on is dragged', head && Math.abs(line().getBoundingClientRect().top - h.top - 2 * sq) < 1, { head });
    line().focus(); await me.key('ArrowUp'); await me.key('Enter');
    check('and moved with the keyboard', front().head.top === head.top - 1, { head: front().head });
    await me.click('.ed-mark-x');
    check('its × puts it back', !front().head);
    await me.click('[data-focus="hat"]');
    check('without the hat it is gone', !line());
    me.close();
  },

  // "Both sides at once" beside the eyes, arms and legs: the same as the Mirror button and its key; off, each arm goes alone.
  async sides() {
    const me = open({ source: { ...lettersSource(FIGURE.map(row => row.replace(/K/g, 'B')).slice(0, 10)), kind: 'legs' } }), arms = () => me.now().source.front.arms, says = () => ['both:eyes', 'both:arms', 'both:legs', 'both:hanging'].map(name => me.one(`[data-focus="${name}"]`)).filter(Boolean).map(el => `${el.dataset.focus} ${el.getAttribute('aria-checked')}`).join();
    const button = () => me.one('[data-focus="tool:mirror"]').getAttribute('aria-pressed'), rows = [], middle = () => !me.one('.ed-middle').hidden, marks = () => me.all('.ed-mark:not(.head)');
    await ready(me);
    for (const part of ['eyes', 'legs', 'arms']) { await me.click(`[data-focus="known:${part}"]`); rows.push(says()); }
    check('the switch is in the open row of its eyes, arms and legs, and on', rows.join() === 'both:eyes true,both:legs true,both:arms true' && middle(), { rows });
    await me.click('[data-focus="ready:arms:block"]');
    const before = me.now().source, steps = me.told.length;
    me.one('[data-focus="both:arms"]').focus(); await me.click('[data-focus="both:arms"]');
    check('switched off, the button and the line in the middle go with it, and nothing on the companion changes', says() === 'both:arms false' && button() === 'false' && !middle() && me.now().source === before && me.told.length === steps, { says: says(), button: button() });
    check('the keyboard stays on the switch', me.on()?.dataset.focus === 'both:arms', { on: me.on()?.dataset.focus });
    await me.key('m');
    const key = [says(), button()].join();
    await me.click('[data-focus="tool:mirror"]');
    check('the key M and the button are the same switch', key === 'both:arms true,true' && says() === 'both:arms false' && button() === 'false', { key, says: says() });
    const sq = parseFloat(me.paper().style.getPropertyValue('--sq')), boxes = () => marks().map(el => { const b = el.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(v => Math.round(v / sq * 10) / 10).join(); }), old = boxes();
    const hold = marks()[1].getBoundingClientRect(), spot = dy => ({ spot: { clientX: hold.left + hold.width / 2, clientY: hold.top + hold.height / 2 + dy } });
    me.send('pointerdown', null, spot(0)); me.send('pointermove', null, spot(2 * sq)); me.send('pointerup', null, spot(2 * sq)); await frame();
    check('one arm is dragged alone, in one step', boxes()[0] === old[0] && boxes()[1] !== old[1] && arms().right?.row === arms().row + 2 && me.told.length === steps + 1, { arms: arms(), told: me.told.length - steps });
    await me.click('[data-focus="tint:arms"]');
    const code = me.one('.ed-code'); code.value = RED; code.dispatchEvent(new Event('input', { bubbles: true })); await me.click('[data-focus="chooser:done"]');
    check('the one that is taken gets the color, alone', arms().right.color === RED && arms().color !== RED, { arms: arms() });
    check('and it moves beside the grid like that', await ready(me));
    marks()[0].focus(); await me.key('Delete');
    check('one is taken away and the other one stays', arms().only === 'right' && marks().length === 1 && arms().color === RED, { arms: arms() });
    await me.key('z', { metaKey: true });
    check('one step back, both are there again', !arms().only && marks().length === 2 && says() === 'both:arms false', { arms: arms(), says: says() });
    await me.click('[data-focus="view:side"]');
    if (!me.one('.ed-known.open[data-part="arms"]') && me.one('[data-focus="known:arms"]')) await me.click('[data-focus="known:arms"]');
    check('seen from the side there is no such switch', !says(), { says: says() });
    me.close();
  },

  // The five drawings of tools/maker/, made from an empty grid with a mouse, and one of each kind with the keyboard: the same squares and
  // the same eyes, mouth, arms, legs and dangling things. (Picked moves aren't compared.)
  async figures() {
    const colorsOf = (source, view = 'front') => source[view].art.map(row => [...row].map(ch => source.colors[ch]?.toLowerCase() ?? '').join()).join('/');
    for (const [name, keys] of [['bit'], ['clawd'], ['lamp'], ['dachshund'], ['jellyfish'], ['bit', true], ['clawd', true], ['jellyfish', true]]) {
      const want = await (await fetch(`/tools/maker/${name}.json`)).json(), me = open(), { art } = want.front, [w, h] = [art[0].length, art.length], bad = [];
      // (With the keyboard a button is reached with Tab and pressed with Enter, which is a click.)
      const press = async focus => {
        const el = me.one(`[data-focus="${focus}"]`), row = el?.closest('.seg, [role="radiogroup"]');
        if (!keys) return me.click(el ?? focus);
        // (In a row of choices the arrow keys go from one to the next.)
        if (row) { row.querySelector('[tabindex="0"]').focus(); for (let i = 0; i < 4 && me.on()?.dataset.focus !== focus; i++) await me.key('ArrowRight'); if (me.on()?.dataset.focus !== focus) bad.push(`${focus} can’t be reached`); return; }
        if (el.tabIndex < 0 || el.disabled) bad.push(`${focus} can’t be reached`);
        el.focus(); el.click(); await frame();
      };
      await until(() => me.one('[data-focus="start:empty"]'));
      await press('start:size:16'); await press('start:empty'); await press(`kind:${want.kind}`);
      await press('size');
      for (const [edge, n] of [['right', w - 16], ['bottom', h - 16]]) for (let i = 0; i < Math.abs(n); i++) await press(`edge:${edge}:${n > 0 ? 'more' : 'less'}`);
      await me.key('b'); if (me.one('[data-focus="tool:mirror"]').getAttribute('aria-pressed') === 'true') await me.key('m');
      let at = null;
      const go = async ([c, r]) => {
        if (me.on() !== me.paper()) me.paper().focus();
        if (me.one('.ed-cursor').hidden) await me.key('ArrowUp');
        const now = /^Column (\d+), row (\d+)/.exec(me.one('.ed-place .ed-said').textContent);
        if (now) at = [now[1] - 1, now[2] - 1];                // (between the corners of a frame it says how large that is)
        for (; at[0] !== c; at[0] += Math.sign(c - at[0])) await me.key(c > at[0] ? 'ArrowRight' : 'ArrowLeft');
        for (; at[1] !== r; at[1] += Math.sign(r - at[1])) await me.key(r > at[1] ? 'ArrowDown' : 'ArrowUp');
      };
      for (const [letter, color] of Object.entries(want.colors)) {
        const hex = color.toLowerCase();
        if (!art.some(row => row.includes(letter))) continue;
        if (me.one(`[data-color="${hex}"]`)) { if (!me.one(`[data-color="${hex}"]`).classList.contains('on')) me.one(`[data-color="${hex}"]`).click(); } else {
          me.one('.ed-plus').click(); await frame();
          const code = me.one('.ed-code'); code.value = hex; code.dispatchEvent(new Event('input', { bubbles: true })); await press('chooser:done');
        }
        await frame();
        for (const [r, row] of art.entries()) for (const run of row.matchAll(new RegExp(`${letter}+`, 'g'))) {
          const [from, to] = [run.index, run.index + run[0].length - 1];
          if (keys) for (let c = from; c <= to; c++) { await go([c, r]); await me.key(' '); } else { me.send('pointerdown', [from, r]); me.send('pointermove', [to, r]); me.send('pointerup', [to, r]); }
        }
      }
      if (want.faces) await press('about:faces');
      const PARTS = ['eyes', 'mouth', 'arms', 'legs', 'hanging'].filter(part => want.front[part]), boxesOf = part => (part === 'mouth' ? [want.front.mouth] : want.front[part].boxes);
      for (const part of PARTS) if (me.one(`[data-focus="known:${part}"]`)) {
        await press(`known:${part}`);
        // (Legs are found by themselves, with nobody asking for them before.)
        if (part === 'legs' && String(me.now().source.front.legs.boxes) !== String(boxesOf(part))) bad.push(`legs found: ${JSON.stringify(me.now().source.front.legs)}`);
        if (want.front[part].how === 'none') { await press(`known:${part}:none`); continue; }
        await press(`known:${part}:frame`);
        // (Whatever was found by itself is taken away first, so that it's all said by hand.)
        for (let i = 0; i < 12 && me.one('.ed-mark:not(.turn)'); i++) { me.one('.ed-mark:not(.turn)').focus(); await me.key('Delete'); }
        if (me.one(`[data-focus="known:${part}:frame"]`).getAttribute('aria-pressed') !== 'true') await press(`known:${part}:frame`);
        for (const [c0, r0, c1, r1] of boxesOf(part)) { if (keys) { await go([c0, r0]); await me.key(' '); await go([c1, r1]); await me.key('Enter'); } else await me.stroke([[c0, r0], [c1, r1]]); }
      }
      const got = me.now().source;
      if (colorsOf(got) !== colorsOf(want)) bad.push(`squares: ${got.front.art.join('/')}`);
      // (An empty grid begins as one with legs, where they're looked for. When it's to have none, nothing found is the same as "none".)
      const partOf = ({ kind, front }, part) => (part === 'legs' && kind !== 'legs' && front.legs.how === 'auto' && !front.legs.boxes.length ? { how: 'none' } : front[part]);
      for (const part of PARTS) if (JSON.stringify(partOf(got, part)) !== JSON.stringify(partOf(want, part))) bad.push(`${part}: ${JSON.stringify(got.front[part])}`);
      for (const key of ['kind', 'faces', 'side', 'height']) if (JSON.stringify(got[key]) !== JSON.stringify(want[key])) bad.push(`${key}: ${JSON.stringify(got[key])}`);
      check(`${name} from an empty grid${keys ? ', with the keyboard alone' : ''}: the same squares and the same parts, and it moves`, !bad.length && await ready(me), { bad });
      me.close();
    }
  },

  // How a stroke ends.
  async strokes() {
    const me = open({ source: emptySource('legs', 16, 16) });
    await me.click('[data-focus="tool:mirror"]');
    await me.stroke([[13, 2], [30, 2], [30, 5], [13, 5]]);
    check('a stroke that leaves the grid goes on where it comes back', me.art().map((row, r) => (/[^.]/.test(row) ? `${r}:${row.replace(/[^.]/g, '#')}` : '')).join('') === '2:.............###5:.............###', { art: letters(me).join('/') });
    me.send('pointerdown', [1, 8]); me.send('pointermove', [-9, 8]); me.send('pointerup', [-9, 8]); await frame();
    check('let go outside, it ends', painted(me) === 8 && me.told.length === 2, { painted: painted(me) });
    const before = me.now().source;
    me.send('pointerdown', [1, 10]); me.send('pointermove', [9, 10]);
    await me.key('Escape');
    me.send('pointermove', [9, 14]); me.send('pointerup', [9, 14]); await frame();
    check('Escape takes a stroke back, and the rest of it draws nothing', me.now().source === before && !seen(me, [5, 10]) && !seen(me, [9, 12]) && me.told.length === 2);
    me.send('pointerdown', [1, 10]); me.send('pointermove', [3, 10]);
    await me.key('z', { metaKey: true });
    me.send('pointerup', [3, 10]); await frame();
    check('Undo while drawing takes back only that stroke', me.now().source === before && me.one('[data-focus="undo"]').disabled === false);
    me.send('pointerdown', [1, 12]); me.send('pointermove', [3, 12]); me.send('pointercancel', [3, 12]); await frame();
    check('a stroke the system breaks off is taken back', painted(me) === 8 && me.now().source === before && !seen(me, [2, 12]), { painted: painted(me) });
    me.send('pointerdown', [1, 14]); me.send('pointermove', [3, 14]); window.dispatchEvent(new Event('blur')); await frame();
    check('one while the window goes to the back stays as far as it went', painted(me) === 11, { painted: painted(me) });
    me.send('pointerup', [3, 14]);
    await me.stroke([[2, 2]], { button: 2, buttons: 2 });
    check('a right click on nothing changes nothing', painted(me) === 11);
    await me.color(RED);
    await me.stroke([[14, 2]], { button: 2, buttons: 2 });
    check('a right click takes the color under it, and draws nothing', me.one('.ed-color.on').dataset.color === BLUE && painted(me) === 11, { color: me.one('.ed-color.on').dataset.color });
    me.close();
  },

  async undo() {
    const me = open(), arts = [];
    await frame();
    const pale = what => Number(getComputedStyle(me.one(`[data-focus="${what}"] .ic`)).opacity) < .6;
    // (Not every browser tells the style of a ::placeholder. So the rule that gives it one is put on something that every browser tells of.)
    const rules = from => [...from].flatMap(rule => [rule, ...rules(rule.cssRules ?? [])]), all = rules([...document.styleSheets, ...document.adoptedStyleSheets ?? []]);
    const name = me.one('.ed-name'), hint = document.createElement('span'), typed = getComputedStyle(name);
    hint.style.cssText = all.find(rule => rule.selectorText?.endsWith('.ed-name::placeholder')).style.cssText;
    name.after(hint);
    const { color, fontWeight } = getComputedStyle(hint), use = me.one('[data-focus="use"]'), its = getComputedStyle(use).color;
    hint.remove();
    check('the hint differs from a name and both arrows are pale', color !== typed.color && fontWeight !== typed.fontWeight && pale('undo') && pale('redo'), { hint: [color, fontWeight], name: [typed.color, typed.fontWeight] });
    check('a name that is longer than its field ends in dots, and so does the hint', typed.textOverflow === 'ellipsis');
    check('the finish button is still readable when it cannot be used', use.getAttribute('aria-disabled') === 'true' && its === color, { button: its, hint: color });
    await me.start();    // Undo now goes back to the first question.
    const ink = (what, key) => getComputedStyle(me.one(what)).getPropertyValue('--' + key).trim();
    const tip = '.ed-tips button.on', mirror = '[data-focus="tool:mirror"]', pencil = '[data-focus="tool:pencil"]';
    check('the pencil is filled and the other choices have a line', ink(pencil, 'fill') === ink(pencil, 'set') && [tip, mirror].every(el => ink(el, 'under') === ink(el, 'ring') && ink(el, 'fill') !== ink(el, 'set')));
    await figure(me);
    await ready(me);
    check('only Redo is pale after coloring', !pale('undo') && pale('redo'));
    const full = me.now().source;
    while (!me.one('[data-focus="undo"]').disabled) { arts.push(me.now().source); await me.click('[data-focus="undo"]'); }
    check('only Undo is pale after the last step back', pale('undo') && !pale('redo'));
    check('undone to the empty grid, and the companion is gone', painted(me) === 0 && await until(() => !me.one('.ed-cover').hidden) && arts.length === 9, { steps: arts.length });
    while (!me.one('[data-focus="redo"]').disabled) { await me.click('[data-focus="redo"]'); if (me.now().source !== arts.pop()) { check('each step comes back as it was', false); break; } }
    check('and back again, with the very same drawing', me.now().source === full && await ready(me));
    await me.key('z', { metaKey: true }); await me.key('z', { ctrlKey: true });
    const two = painted(me);
    await me.key('z', { metaKey: true, shiftKey: true }); await me.key('y', { ctrlKey: true });
    check('the keys do the same', two < painted(me) && me.now().source === full);
    me.close();
  },

  async finger() {
    const me = open({ source: emptySource('legs', 16, 16) }), finger = { pointer: 'touch' };
    await me.click('[data-focus="tool:mirror"]');
    me.send('pointerdown', [2, 2], finger);
    const waits = !seen(me, [2, 2]);
    me.send('pointerup', [2, 2], finger); await frame();
    check('a tap colors its square, when the finger is lifted', waits && painted(me) === 1);
    await me.stroke([[2, 4], [9, 4]], finger);
    check('a finger draws', painted(me) === 9, { painted: painted(me) });
    await me.color(RED);
    me.send('pointerdown', [5, 4], finger);
    const took = await until(() => me.one('.ed-color.on').dataset.color === BLUE, 1500);
    me.send('pointermove', [5, 9], finger); me.send('pointerup', [5, 9], finger); await frame();
    check('a finger that rests takes the color and draws nothing', took && painted(me) === 9, { took, painted: painted(me) });
    me.send('pointerdown', [2, 8], finger); me.send('pointermove', [6, 8], finger);
    me.send('pointerdown', [12, 12], { ...finger, id: 2, primary: false }); me.send('pointermove', [12, 14], { ...finger, id: 2, primary: false }); me.send('pointermove', [6, 14], finger);
    me.send('pointerup', [12, 14], { ...finger, id: 2, primary: false }); me.send('pointerup', [6, 14], finger); await frame();
    check('a second finger on the grid ends the stroke and keeps it, and draws nothing itself', painted(me) === 14 && letters(me)[8] === '..BBBBB.........', { art: letters(me).slice(8).join('/') });
    await me.stroke([[1, 10], [2, 10]], finger);
    check('after that a finger draws again', painted(me) === 16, { painted: painted(me) });
    const steps = me.told.length, count = painted(me), tool = () => me.one('.ed-tool[aria-pressed="true"]').dataset.name;
    me.send('pointerdown', [2, 12], finger); await me.key('Escape'); me.send('pointerup', [2, 12], finger); await frame();
    const lifted = painted(me);
    me.send('pointerdown', [2, 12], finger); await me.key('Escape'); me.send('pointermove', [6, 12], finger); me.send('pointerup', [6, 12], finger); await frame();
    check('Escape before a finger has colored anything calls it off, lifted there or moved on', lifted === count && painted(me) === count && me.told.length === steps, { count, lifted, painted: painted(me) });
    // Another finger on the preview, which is a page of its own, and one that taps a tool.
    await ready(me);
    const middle = selector => { const b = me.one(selector).getBoundingClientRect(); return { clientX: b.left + b.width / 2, clientY: b.top + b.height / 2 }; }, under = selector => { const { clientX, clientY } = middle(selector); return document.elementFromPoint(clientX, clientY); };
    const other = (type, selector, more = {}) => under(selector).dispatchEvent(new PointerEvent(type, { ...middle(selector), pointerId: 2, pointerType: 'touch', isPrimary: false, bubbles: true, cancelable: true, composed: true, ...more }));
    const there = under('iframe').tagName;
    me.send('pointerdown', [2, 14], finger); me.send('pointermove', [4, 14], finger); other('pointerdown', '.ed-stage-place'); me.send('pointermove', [9, 14], finger); me.send('pointerup', [9, 14], finger); await frame();
    check('while one finger is on the grid the page hears of another one on the preview, and that ends the stroke', there !== 'IFRAME' && letters(me)[14] === '..BBB...........', { there, row: letters(me)[14] });
    me.send('pointerdown', [2, 15], finger); me.send('pointermove', [4, 15], finger);
    other('pointerdown', '[data-focus="tool:eraser"]'); other('pointerup', '[data-focus="tool:eraser"]'); await frame();
    me.send('pointermove', [9, 15], finger); me.send('pointerup', [9, 15], finger); await frame();
    check('a tool another finger taps is chosen, and the stroke is kept', tool() === 'eraser' && letters(me)[15] === '..BBB...........', { tool: tool(), row: letters(me)[15] });
    other('pointerdown', '[data-focus="tool:pencil"]'); other('pointerup', '[data-focus="tool:fill"]'); other('pointerdown', '[data-focus="tool:pencil"]'); other('pointercancel', '[data-focus="tool:pencil"]'); other('pointerup', '[data-focus="tool:pencil"]'); await frame();
    check('... but not one it only slides off, or whose tap is called off', tool() === 'eraser', { tool: tool() });
    await me.color(RED);
    for (const name of ['select', 'size']) {
      await me.click(`[data-focus="tool:${name}"]`);
      me.send('pointerdown', [5, 4], finger); await pause(650); me.send('pointerup', [5, 4], finger);
      check('a long press leaves the tool and color alone', tool() === name && me.one('.ed-color.on').dataset.color === RED, { name, tool: tool() });
    }
    await me.click('[data-focus="tool:pencil"]');
    me.send('pointerdown', [5, 4], finger); me.send('pointercancel', [5, 4], finger);
    await pause(550);
    check('a cancelled press takes no color', me.one('.ed-color.on').dataset.color === RED);
    place.style.height = '400px'; place.style.width = '360px'; await frame();
    const body = me.one('.ed-body');
    body.scrollTop = 50;
    me.send('pointerdown', [5, 4], finger); body.scrollTop += 30;
    await pause(550); me.send('pointerup', [5, 4], finger);
    check('scrolling under a resting finger takes no color', me.one('.ed-color.on').dataset.color === RED);
    place.style.height = '782px'; place.style.width = '1040px'; await frame();
    await me.click('.ed-plus');
    const hue = me.one('.ed-hues');
    const hit = high => {
      const b = hue.getBoundingClientRect();
      return b.height >= high && [b.top + 1, b.bottom - 1].every(y => hue.contains(document.elementFromPoint(b.left + b.width / 2, y)));
    };
    check('the hue strip takes a press at both edges', hit(24));
    if (new URLSearchParams(location.search).has('run')) {
      const coarse = touch => fetch('/hand', { method: 'POST', body: JSON.stringify({ touch }) });
      try {
        await coarse(true); await frame();
        check('with a coarse pointer the hue strip takes a finger', matchMedia('(pointer: coarse)').matches && hit(40), { high: hue.offsetHeight });
      } finally { await coarse(false); await frame(); }
    }
    me.close();
  },

  async keyboard() {
    const me = open();
    await along(me, '.ed-sizes button');
    await me.start('noLegs', 12);
    const place = me.one('.ed-place .ed-said').textContent, called = me.paper().getAttribute('aria-label');
    check('the grid has the keyboard once it is there, and says its name, the square and its color', me.on() === me.paper() && place === 'Column 1, row 1: empty' && called === 'Your companion, 12 squares wide and 12 high', { place, called });
    const keys = one => one.one(`#${one.paper().getAttribute('aria-describedby') ?? 'none'}`)?.textContent ?? null;
    check('and what the arrow keys and the space bar do there', keys(me) === 'Arrow keys go from square to square, the space bar paints.', { keys: keys(me) });
    if (me.one('.ed-cursor').hidden) await me.key('ArrowRight');   // (the first press only shows where it is)
    await me.key('ArrowRight'); await me.key('ArrowDown'); await me.key(' ');
    check('arrows go from square to square, Space colors, both halves', letters(me)[1] === '.B........B.', { row: letters(me)[1] });
    check('it says where that is and what is there', me.one('.ed-place .ed-said').textContent === 'Column 2, row 2: blue', { said: me.one('.ed-place .ed-said').textContent });
    await me.key('m'); await me.key('ArrowDown'); await me.key('Enter');
    check('M: no mirror any more', letters(me)[2] === '.B..........', { row: letters(me)[2] });
    await me.key('e'); await me.key(' ');
    check('E: the eraser', letters(me)[2] === '............' && me.one('[data-focus="tool:eraser"]').getAttribute('aria-pressed') === 'true');
    await me.key('g'); await me.key(' ');
    check('G: fill', painted(me) === 144, { painted: painted(me) });
    await me.key('b'); await me.key('i'); await me.key(' ');
    check('I: takes a color, then it is the pencil again', me.one('[data-focus="tool:pencil"]').getAttribute('aria-pressed') === 'true' && painted(me) === 144);
    const field = me.one('.ed-name'), tool = () => me.one('.ed-tool[aria-pressed="true"]').dataset.name;
    field.focus(); await me.key('e'); await me.key('Delete');
    check('no key does anything while somebody types', tool() === 'pencil' && painted(me) === 144);
    field.value = '  Bobby\u0007 '; await me.key('Enter');
    check('a name is cleaned and kept as one step', me.now().name === 'Bobby' && me.told.at(-1).name === 'Bobby', { name: me.now().name });
    await me.key('z', { metaKey: true });
    check('undone, it has the old name', me.now().name === '' && field.value === '', { name: field.value });
    await along(me, '.ed-colors [data-color]');
    await me.click('[data-focus="view:side"]'); const side = keys(me);
    await me.click('[data-focus="view:front"]');
    check('also on the suggested side, which can be colored right away', side === keys(me) && !!side, { side, front: keys(me) });
    me.close();
    const grid = open({ source: emptySource('legs', 12, 12) });
    if (grid.one('.ed-cursor').hidden) await grid.key('ArrowRight');
    await grid.key('ArrowRight'); await grid.key(' '); await grid.key('s');
    for (const [key, words] of [
      ['Enter', 'Selecting 1 by 1 at column 2, row 1.'],
      ['ArrowRight', 'Selecting 2 by 1 at column 2, row 1.'],
      ['Enter', 'Selected 2 by 1 at column 2, row 1.'],
      ['ArrowDown', 'Moving 2 by 1 at column 2, row 2.'],
      ['Enter', 'Placed 2 by 1 at column 2, row 2.'],
      ['ArrowLeft', 'Moving 2 by 1 at column 1, row 2.'],
      ['Escape', 'Selected 2 by 1 at column 2, row 2.'],
      ['Escape', 'Selection cleared.'],
    ]) {
      await grid.key(key);
      const said = grid.one('.ed-place .ed-said').textContent;
      check(words, said === words, { said });
    }
    grid.close();
  },

  async tools() {
    const art = emptySource('noLegs', 12, 12), box = paint(art, 'front', [0, 1, 2].flatMap(r => [0, 1, 2].map(c => [c + 2, r + 2])), BLUE), me = open({ source: box });
    await me.key('s');
    await me.stroke([[2, 2], [4, 4]]);
    check('a selection has its frame', !me.one('.ed-frame').hidden && !me.told.length);
    await me.stroke([[3, 3], [6, 6]]);
    check('dragged, it floats: nothing is kept yet', !me.told.length && seen(me, [7, 7]) === '61,180,245' && !seen(me, [2, 2]));
    await me.key('ArrowRight'); await me.key('ArrowRight'); await me.key('Enter');
    check('put down, it is one step', me.told.length === 1 && letters(me)[5] === '.......BBB..', { rows: letters(me).slice(4, 9).join('/') });
    await me.key('ArrowDown'); await me.key('Escape');
    check('Escape puts it back', me.told.length === 1 && letters(me)[5] === '.......BBB..' && seen(me, [8, 5]));
    await me.key('Delete');
    check('Delete empties it', painted(me) === 0 && me.told.length === 2);
    await me.key('z', { metaKey: true });
    await me.click('[data-focus="tool:size"]');
    await me.click('[data-edge="right"][data-way="more"]');
    check('a column more at the right, also in the grid’s name', me.art()[0].length === 13 && painted(me) === 9 && me.paper().getAttribute('aria-label') === 'Your companion, 13 squares wide and 12 high', { called: me.paper().getAttribute('aria-label') });
    for (let i = 0; i < 5; i++) await me.click('[data-edge="top"][data-way="less"]');
    check('five empty rows go without a question', me.art().length === 7, { rows: me.art().length });
    await me.click('[data-edge="top"][data-way="less"]'); await me.click('[data-edge="top"][data-way="less"]');
    const said = me.one('.ed-top .ed-words')?.textContent;
    check('before colored ones go, it says how many', said === 'This cuts off 2 colored rows.' && me.art().length === 7 && !me.one('.ed-goes').hidden, { said });
    await me.click('[data-focus="answer:yes"]');
    check('then they go, and the keyboard is on the grid', me.art().length === 5 && painted(me) === 3 && me.on() === me.paper(), { rows: me.art().length, painted: painted(me) });
    await me.key('z', { metaKey: true });
    check('and one undo brings them back', painted(me) === 9 && me.art().length === 7);
    await me.click('[data-focus="do:right"]');
    check('everything moves one square', letters(me)[0].indexOf('B') === 8, { row: letters(me)[0] });
    // A kind that is chosen while something floats: both are kept.
    await me.key('s'); await me.stroke([[8, 0], [10, 2]]); await me.stroke([[9, 1], [9, 3]]);
    await me.click('[data-focus="kind:floats"]');
    check('a choice in the panel first puts down what floats', me.now().source.kind === 'floats' && letters(me)[2].includes('BBB') && !letters(me)[1].includes('B'), { kind: me.now().source.kind, art: letters(me).join('/') });
    // The eraser's fourth choice.
    const tips = () => me.all('.ed-tips button').map(b => b.dataset.focus.slice(4) + (b.classList.contains('on') ? '!' : '')).join(), choices = [];
    await me.key('e'); await me.click('[data-focus="tip:area"]'); choices.push(tips());
    await me.key('b'); choices.push(tips()); await me.key('e'); choices.push(tips());
    await me.stroke([letters(me).map((row, r) => [row.indexOf('B'), r]).find(([c]) => c >= 0)]);
    check('the eraser can empty a whole area with one click, and that is not for the pencil', choices.join(' ') === '1,2,3,area! 1!,2,3 1,2,3,area!' && !painted(me) && me.one('[data-focus="tip:area"]').title === 'The whole area', { choices, painted: painted(me) });
    me.close();
  },

  // Copying a selection: with the keys, the buttons over the grid and Alt, to the side and to another drawing.
  async copying() {
    const clipboard = { piece: null }, me = open({ source: lettersSource(FIGURE), clipboard }), does = () => me.all('.ed-top .ed-small').map(b => b.dataset.focus.slice(3)).join(), key = (name, more) => me.key(name, { metaKey: true, ...more });
    const field = me.one('.ed-name');
    await me.key('s');
    check('before anything is copied there is nothing to paste', does() === '' && me.one('.ed-top .ed-hint'), { does: does() });
    await me.stroke([[4, 10], [5, 12]]);
    check('a selection has its buttons', does() === 'across,over,copy,cut,trash', { does: does() });
    field.focus(); await key('c'); await key('x');
    check('while somebody types the keys are for the text', !clipboard.piece && !me.told.length && same(letters(me), FIGURE));
    me.paper().focus();
    const event = new KeyboardEvent('keydown', { key: 'c', ctrlKey: true, bubbles: true, cancelable: true, composed: true }); me.paper().dispatchEvent(event); await frame();
    check('Ctrl+C copies, and the browser doesn’t', clipboard.piece?.cells.length === 6 && event.defaultPrevented && does().includes('paste'), { does: does() });
    await key('v'); await me.key('ArrowRight'); await me.key('ArrowRight'); await me.key('ArrowRight');
    check('Cmd+V: it floats where it was, and the arrows move it', !me.told.length && seen(me, [7, 11]) && seen(me, [4, 11]) && !me.one('.ed-frame').hidden);
    await me.key('Enter');
    check('put down, it is one step', me.told.length === 1 && letters(me)[11] === '....BB.BB.BB....', { row: letters(me)[11] });
    await key('z');
    await me.stroke([[4, 10], [5, 12]]); await me.stroke([[4, 11], [7, 11]], { alt: true }); await me.key('Enter');
    check('dragged with Alt held, what was there stays', me.told.length === 3 && letters(me)[11] === '....BB.BB.BB....', { row: letters(me)[11], told: me.told.length });
    await key('z');
    await me.stroke([[4, 10], [5, 12]]); await me.click('[data-focus="do:cut"]');
    check('Cut takes it out', letters(me)[11] === '..........BB....', { row: letters(me)[11] });
    await me.click('[data-focus="do:paste"]');
    check('Paste brings it back to where it was, and the keyboard goes to the grid', seen(me, [4, 11]) && me.on() === me.paper(), { on: me.on()?.dataset.focus });
    await me.key('Escape');
    check('Escape calls it off', !seen(me, [4, 11]) && letters(me)[11] === '..........BB....');
    await me.click('[data-focus="view:side"]'); await me.click('[data-focus="side:drawn"]'); await key('v'); await me.key('Enter');
    check('it can be pasted on the side', letters(me, 'side')[11].startsWith('....BB'), { row: letters(me, 'side')[11] });
    me.close();
    const next = open({ source: emptySource('noLegs', 8, 8), clipboard });
    await next.key('v', { ctrlKey: true });
    check('and in the next drawing, there in the middle', seen(next, [3, 2]) === rgb(BLUE) && seen(next, [4, 4]) === rgb(BLUE) && !seen(next, [2, 2]) && next.one('[data-focus="tool:select"]').getAttribute('aria-pressed') === 'true');
    next.close();
  },

  async colors() {
    const me = open();
    await me.start();
    await figure(me);
    const steps = me.told.length;
    await me.color(BLUE);
    await me.click('.ed-color.on');
    const field = me.one('.ed-code');
    field.value = '#e5484d'; field.dispatchEvent(new Event('input', { bubbles: true })); await frame();
    check('a color that is changed changes on the grid at once, but isn’t kept yet', seen(me, [7, 7]) === '229,72,77' && me.told.length === steps, { seen: seen(me, [7, 7]), told: me.told.length - steps });
    field.value = '96d35f'; field.dispatchEvent(new Event('input', { bubbles: true }));
    field.value = '#E5484D'; field.dispatchEvent(new Event('input', { bubbles: true })); await frame();
    await me.click('[data-focus="chooser:done"]');
    check('closed, every square with it has the new one, as one step', me.told.length === steps + 1 && same(letters(me), FIGURE.map(row => row.replace(/B/g, 'R'))), { told: me.told.length - steps });
    await me.key('z', { metaKey: true });
    check('one undo brings the old one back', same(letters(me), FIGURE));
    await me.color(BLUE); await me.click('.ed-color.on');
    const shades = me.one('.ed-shades'), b = shades.getBoundingClientRect(), fire = (type, x, y) => shades.dispatchEvent(new PointerEvent(type, { clientX: b.left + x * b.width, clientY: b.top + y * b.height, pointerId: 1, bubbles: true, cancelable: true }));
    fire('pointerdown', 0.1, 0.1); fire('pointermove', 1, 0); fire('pointerup', 1, 0); await frame();
    const strong = seen(me, [7, 7]);
    await me.key('Escape');
    check('Escape: nothing happened', strong !== '61,180,245' && seen(me, [7, 7]) === '61,180,245' && !me.one('.ed-chooser') && same(letters(me), FIGURE), { strong, seen: seen(me, [7, 7]) });
    // The system breaks off a drag: the color is again what it was before that drag, in the chooser and on the grid.
    await me.click('.ed-color.on');
    const drag = (selector, end) => { const el = me.one(selector), c = el.getBoundingClientRect(); for (const [type, x, y] of [['pointerdown', 0.3, 0.3], ['pointermove', 0.9, 0.1], [end, 0.9, 0.1]]) el.dispatchEvent(new PointerEvent(type, { clientX: c.left + x * c.width, clientY: c.top + y * c.height, pointerId: 1, bubbles: true, cancelable: true })); };
    const shown = () => [me.one('.ed-code').value, seen(me, [7, 7])].join(' '), first = shown(), shadesAt = () => ['left', 'top'].map(side => me.one('.ed-shades .ed-dot').style[side]).join(), dot = shadesAt();
    drag('.ed-shades', 'pointercancel'); await frame();
    const back = shown(), dotBack = shadesAt();
    const typedIn = me.one('.ed-code'); typedIn.value = '#96d35f'; typedIn.dispatchEvent(new Event('input', { bubbles: true })); await frame();
    drag('.ed-hues', 'pointercancel'); drag('.ed-shades', 'pointercancel'); await frame();
    const second = shown();
    typedIn.value = BLUE; typedIn.dispatchEvent(new Event('input', { bubbles: true }));
    drag('.ed-shades', 'pointercancel'); const count = me.told.length;
    await me.click('[data-focus="chooser:done"]');
    check('a drag the system breaks off leaves the color as it was before it, and is no step', back === first && dotBack === dot && second === '#96d35f 150,211,95' && me.told.length === count && same(letters(me), FIGURE), { first, back, second, steps: me.told.length - count });
    await me.click('.ed-plus');
    const fresh = me.one('.ed-code'), taken = [];
    fresh.value = '#f2c75c'; fresh.dispatchEvent(new Event('input', { bubbles: true }));
    const shade = me.one('.ed-shades'), value = () => shade.getAttribute('aria-valuenow'), says = () => shade.getAttribute('aria-valuetext');
    shade.focus();
    const words = [says()];
    for (let i = 0; i < 3; i++) { await me.key('ArrowRight'); words.push(says()); }
    check('each shade of yellow says its exact color', value() === '95' && words.join() === 'yellow #f2c75c,yellow #f2c452,yellow #f2c149,yellow #f2bf3f', { words });
    for (const [key, end] of [['ArrowDown', '0'], ['ArrowUp', '100']]) {
      for (let i = 0; i < 7; i++) await me.key(key, { shiftKey: true });
      check('the shade reports brightness to the end of the field', value() === end && says().endsWith(fresh.value), { end, value: value(), says: says() });
    }
    for (const at of [3, 5]) { fresh.focus(); fresh.setSelectionRange(at, at); await me.click(fresh); taken.push([fresh.selectionStart, fresh.selectionEnd].join('-')); }
    check('the first click into its code takes all of it, to type another one, and the next one sets the caret', taken.join() === '0-7,5-5', { taken });
    fresh.value = '#123456'; fresh.dispatchEvent(new Event('input', { bubbles: true }));
    await me.click('[data-focus="chooser:done"]');
    await me.stroke([[0, 0]]);
    check('a new color is there and drawn with', Object.values(me.now().source.colors).includes('#123456') && painted(me));
    me.close();

    // The colors at hand: this drawing's and those of others, one click for one of them.
    const others = [{ name: 'Clay', colors: ['#d77757', '#211a16'] }, { name: 'Nobody', colors: [] }, { name: 'Bit', colors: [BLUE, '#8fdcff'] }], it = open({ source: lettersSource(FIGURE), others: () => others }), hand = () => it.all('.ed-hand-of').map(of => [of.querySelector('b').textContent, ...[...of.querySelectorAll('button')].map(b => b.dataset.color)].join(' '));
    const order = JSON.stringify(it.now().source.colors), inPalette = () => it.all('.ed-colors [data-color]').map(b => b.dataset.color);
    const before = inPalette();
    await it.color(BLUE); await it.click('.ed-plus');
    check('at hand are the colors of this drawing and of the others, by whose they are', hand().join('; ') === `Used here ${DARK}; Clay #d77757 #211a16; Bit ${BLUE} #8fdcff`, { hand: hand() });
    await it.click('.ed-hand [data-color="#d77757"]');
    check('one click takes one, and the chooser stays, to make it lighter or darker', !!it.one('.ed-chooser') && it.one('.ed-code').value === '#d77757' && !it.told.length, { code: it.one('.ed-code')?.value });
    await it.stroke([[0, 0]]);
    check('coloring goes on with it, and the chooser is over; it comes after the others, which stay where they were', !it.one('.ed-chooser') && it.one('.ed-color.on').dataset.color === '#d77757' && JSON.stringify(it.now().source.colors).startsWith(order.slice(0, -1)) && inPalette().join() === [...before.filter(color => !STARTER.includes(color)), '#d77757', ...STARTER].join(), { before, palette: inPalette() });
    await it.click('.ed-plus');
    const buttons = it.all('.ed-hand button'), stops = buttons.filter(b => b.tabIndex === 0);
    buttons[0].focus(); await it.key('ArrowRight');
    check('with the keyboard they are one stop, and the arrows go along them', stops.length === 1 && it.on() === buttons[1], { stops: stops.length });
    await it.key('Escape');
    await it.color(BLUE); await it.click('.ed-color.on'); await it.click('.ed-hand [data-color="#8fdcff"]'); await it.click('[data-focus="chooser:done"]');
    check('while a color is changed, a click changes every square with it, as one step', it.told.length === 2 && inPalette().includes('#8fdcff') && !Object.values(it.now().source.colors).includes(BLUE) && !it.one('.ed-chooser'), { told: it.told.length, palette: inPalette().slice(0, 3) });
    await it.key('z', { metaKey: true });
    check('and one Undo brings the old one back', Object.values(it.now().source.colors).includes(BLUE));
    it.close();

    let source = emptySource('noLegs', 8, 8);
    for (let i = 0; i < 64; i++) source = paint(source, 'front', [[i % 8, Math.floor(i / 8)]], `#0000${(i + 16).toString(16)}`);
    const full = open({ source });
    await full.click('[data-focus="tool:mirror"]');
    await full.click('[data-color="#e5484d"]');
    check('the 65th color is refused in words, where the colors are', full.one('.ed-palette .ed-words').textContent === '64 colors is the most. Pick one of these.' && !full.one('.ed-palette .ed-words').hidden, { said: full.one('.ed-palette .ed-words').textContent });
    await full.stroke([[0, 0], [3, 0]]);
    check('and nothing is drawn with it', !Object.values(full.now().source.colors).includes('#e5484d'), { colors: Object.keys(full.now().source.colors).length });
    full.close();
  },

  async side() {
    for (const dir of ['ltr', 'rtl']) {
      const one = open({ source: lettersSource(FIGURE) });
      one.one('.companion-editor').dir = dir;
      await one.click('[data-focus="view:side"]');
      one.one('[data-focus="side:front"]').focus();
      for (const [key, which] of [[dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight', 'plain'], ['ArrowUp', 'front'], ['ArrowUp', 'drawn']]) {
        await one.key(key);
        const stops = one.all('.ed-choices [role="radio"]').filter(el => el.tabIndex === 0);
        check('the side choices have one stop and the arrows choose and wrap', stops.length === 1 && stops[0] === one.on() && one.on().getAttribute('aria-checked') === 'true' && one.on().dataset.focus === `side:${which}`, { dir, key, which, on: one.on().dataset.focus });
      }
      one.close();
    }
    const me = open();
    await me.start();
    await figure(me);
    await me.click('[data-focus="view:side"]');
    const made = drawingOf(me), then = gridOf(me), locked = me.one('[data-focus="tool:pencil"]').getAttribute('aria-disabled'), steps = me.told.length;
    check('the suggestion has its tools and a way to start empty', locked !== 'true' && me.one('.ed-made') && me.one('[data-focus="do:side-empty"]') && me.one('.ed-tips'), { locked });
    await me.color(DARK);
    me.send('pointerdown', [1, 1]); me.send('pointermove', [5, 1]); await frame();
    check('a held stroke is shown over the suggestion', seen(me, [3, 1]) === rgb(DARK) && me.one('.ed-made') && me.told.length === steps);
    await me.key('Escape'); me.send('pointerup', [5, 1]); await frame();
    check('Escape leaves the suggestion and no step', drawingOf(me) === made && me.told.length === steps, { other: changedSince(me, then), told: me.told.length - steps });
    await me.stroke([[8, 1]]);
    check('one stroke keeps a side of its own without mirroring', me.now().source.side.from === 'drawn' && letters(me, 'side')[1].replace(/\./g, '').length === 1 && me.told.length === steps + 1);
    await me.key('z', { metaKey: true });
    check('one Undo brings back the suggestion', me.now().source.side.from === 'front' && me.one('.ed-made') && drawingOf(me) === made && same(letters(me), FIGURE), changedSince(me, then));
    await me.key('z', { metaKey: true, shiftKey: true });
    check('Redo brings both back', me.now().source.side.from === 'drawn' && letters(me, 'side')[1].includes('K'));
    await me.key('z', { metaKey: true });
    const beforeOwn = me.told.length;
    await me.click('[data-focus="side:drawn"]');
    check('drawn by hand it begins as the one that was made', me.now().source.side.from === 'drawn' && same(middles(gridOf(me)), middles(then)) && me.told.length === beforeOwn + 1, { other: changedSince(me, then), told: me.told.length - beforeOwn });   // (the line over the grid is shorter then, and the squares are larger)
    await me.stroke([[8, 1]]);
    check('now it can be drawn on, and the mirror is off there', letters(me, 'side')[1].replace(/\./g, '').length === 1, { row: letters(me, 'side')[1] });
    const backAt = key => {
      const el = me.on(), b = el.getBoundingClientRect();
      return el.dataset.focus === key && el.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2));
    };
    await me.click('[data-focus="side:plain"]');
    await me.click('[data-focus="side:keep"]');
    check('Keep it returns to the choice that asked', backAt('side:plain'));
    await me.click('[data-focus="side:front"]'); await me.key('Escape');
    check('Escape returns to the choice that asked', backAt('side:front'));
    await me.click('[data-focus="side:front"]');
    check('before it is thrown away, it asks', me.now().source.side.from === 'drawn' && me.one('.ed-about .note'));
    await me.click('[data-focus="side:go"]');
    check('then it is made from the front again', me.now().source.side.from === 'front');
    check('Delete it returns to the new choice', backAt('side:front'));
    await me.key('z', { metaKey: true });
    check('one undo brings the drawing back', me.now().source.side.from === 'drawn' && letters(me, 'side')[1].includes('K'));
    await me.click('[data-focus="view:front"]');
    await me.click('[data-focus="about:faces"]');
    check('so does a front that is said to show the side', me.now().source.side?.from === 'drawn' && me.one('.ed-about .note'));
    await me.key('Escape');
    check('Escape returns to the facing switch', backAt('about:faces'));
    await me.click('[data-focus="about:faces"]');
    await me.click('[data-focus="side:go"]');
    check('Delete it returns to the facing switch', backAt('about:faces'));
    check('and then there is only one view, without the mirror', me.now().source.faces === 'right' && !me.one('[data-focus="view:side"]') && me.one('[data-focus="tool:mirror"]').getAttribute('aria-pressed') === 'false');
    await me.key('z', { metaKey: true });
    check('undone, both are there', me.now().source.side.from === 'drawn' && me.one('[data-focus="view:side"]'));
    me.close();
    // One that begins with nothing on it, and one of which nothing would be left.
    const two = open({ source: lettersSource(FIGURE, { mouth: [4, 3, 11, 12] }) }), says = () => two.one('.ed-about').textContent, gone = 'Nothing would be left without the face.';
    await ready(two); await two.click('[data-focus="view:side"]');
    const told = says();
    await two.click('[data-focus="side:new"]');
    check('it says when the side is seen, and one can begin with nothing on it', told.includes('When it climbs or flies.') && letters(two, 'side').every(row => /^\.+$/.test(row)) && !two.one('[data-focus="side:new"]') && await until(() => two.one('.ed-preview .ed-words').textContent.startsWith('There’s too little on the side.')), { said: two.one('.ed-preview .ed-words').textContent });
    await two.key('z', { metaKey: true });
    check('one step back it is made from the front', two.now().source.side.from === 'front' && two.one('[data-focus="side:new"]') && !says().includes(gone));
    await two.click('[data-focus="side:plain"]');
    check('where nothing is left without the face it says so, and there is none on the grid', await until(() => says().includes(gone)) && !seen(two, [7, 7]) && two.one('.ed-top').textContent.includes('This is a suggestion.') && await ready(two), { says: says(), top: two.one('.ed-top').textContent });
    await two.color(RED); await two.stroke([[7, 7]]);
    check('one stroke starts on empty paper', two.now().source.side.from === 'drawn' && letters(two, 'side').join('').replace(/\./g, '') === 'R');
    two.close();
  },

  // The tab "Animations": a row for each moment, a tile with a small picture for each move, and a click on one.
  async moves() {
    const attack = '[data-focus="moment:attack"]', sleep = '[data-focus="moment:sleep"]', tab = name => `[data-focus="tab:${name}"]`, tile = (as, id) => `[data-focus="move:${as}:${id}"]`, drawn = me => me.all('.ed-tile canvas').filter(one => one.matches('.ed-drawn')).length;
    const picture = one => { const { data } = one.getContext('2d').getImageData(0, 0, one.width, one.height); let sum = 0; for (let i = 0; i < data.length; i++) sum = Math.imul(sum ^ data[i], 16777619); return sum; };
    const bare = lettersSource(FIGURE, { legs: { how: 'painted', boxes: [[4, 10, 5, 12], [10, 10, 11, 12]] } }), me = open({ source: bare }), asked = [], picks = () => me.now().source.picks, on = () => me.all('.ed-tile.on').map(one => one.dataset.focus), words = as => me.one(`.ed-known[data-part="${as}"] > .ed-words`).textContent;
    await ready(me);
    me.one('iframe').contentWindow.addEventListener('message', ({ data }) => { if (data.type === 'play') asked.push(data.key); });

    // The tabs.
    const card = () => ({ body: me.one('.ed-about[aria-labelledby$="body"]').hidden, moves: me.one('.ed-moves').hidden, chosen: me.all('[role="tab"]').filter(one => one.getAttribute('aria-selected') === 'true' && one.tabIndex === 0).map(one => one.dataset.focus).join() });
    me.one(tab('body')).focus(); await me.key('ArrowRight');
    const right = card(); await me.key('Home'); const home = card(); await me.key('End');
    check('two tabs, and the arrow keys, Home and End open them', right.chosen === 'tab:moves' && right.body && !right.moves && home.chosen === 'tab:body' && !home.body && card().chosen === 'tab:moves' && me.on() === me.one(tab('moves')), { right, home });
    await until(() => me.one(`${sleep} small`).textContent);
    check('a row for each moment says what it does then', me.all('.ed-moves .ed-known-head').map(one => [...one.querySelectorAll('span:not(.ic), small')].map(part => part.textContent).join(': ')).join('; ') === 'When it walks: Walks; When it hops: Hops; When it goes far: Jetpack, hook and more; When it sleeps: Lies down; In a fight: As it does by itself; When a bug turns up: Stomp; When it wins: As it does by itself; When it loses: As it does by itself; Now and then: Hide and peek + 2 more; Dances: As it does by itself; With the mouse pointer: Jumps up at it', { said: me.one('.ed-moves').textContent });
    check('and no worker is there before a row is open', running.workers.size === 0 && !me.told.length);

    // The pictures.
    const from = performance.now(); let first = 0;
    await me.click(sleep);
    await until(() => { first ||= drawn(me) && performance.now() - from; return drawn(me) === 6; });
    const all = performance.now() - from, kinds = new Set(me.all('.ed-tile canvas').map(picture)).size;
    check('an open row has a picture on every tile, soon', drawn(me) === 6 && kinds === 6 && first < 3000 && all < 6000, { ms: Math.round(first), all: Math.round(all), kinds, dots: `${me.one('.ed-tile canvas').width}x${me.one('.ed-tile canvas').height}` });

    // A click: one step, the mark, and it plays once.
    await me.click(tile('sleep', 'dig'));
    check('a click picks a move, in one step', me.told.length === 1 && picks().sleep === 'dig' && on().join() === 'move:sleep:dig' && me.one(tile('sleep', 'dig')).getAttribute('aria-checked') === 'true' && me.one(`${sleep} small`).textContent === 'Digs in', { told: me.told.length, picks: picks(), on: on() });
    check('and the preview plays it', await until(() => asked.includes('nap')), { asked });
    await until(() => me.now().source.picks.sleep); asked.length = 0;
    await me.click(tile('sleep', 'dig'));
    check('once more on the same: no step, and it plays again', await until(() => asked.length) && asked.join() === 'nap' && me.told.length === 1, { asked, told: me.told.length });
    asked.length = 0; await me.key('z', { metaKey: true }); await pause(600);
    check('Undo takes it back and plays nothing', !asked.length && !picks().sleep && on().join() === 'move:sleep:liedown', { asked, on: on() });

    // With the keys.
    me.one(sleep).focus();
    const stops = me.all('.ed-tile').filter(one => one.tabIndex === 0);
    stops[0].focus(); await me.key('ArrowLeft'); const left = me.on().dataset.focus; await me.key('End'); const end = me.on().dataset.focus; await me.key('ArrowUp'); const up = me.on().dataset.focus;
    me.on().click(); await frame();
    check('with the keys: one stop among the tiles, arrows between them, and picking keeps the place', stops.length === 1 && left === 'move:sleep:sit' && end === 'move:sleep:dreamcloud' && up === 'move:sleep:liedown' && me.on().dataset.focus === up, { stops: stops.length, left, end, up, on: me.on().dataset.focus });
    await me.key('Escape');
    check('Escape closes the row and stays on its head', me.one(sleep).getAttribute('aria-expanded') === 'false' && !me.one('.ed-tile') && me.on() === me.one(sleep));

    // Several at once.
    await me.click('[data-focus="moment:idle"]'); asked.length = 0;
    await me.click(tile('idle', 'popup')); await until(() => asked.length);
    const four = [picks().idle.join(), asked.join(), me.one(tile('idle', 'popup')).getAttribute('aria-pressed')]; asked.length = 0;
    await me.click(tile('idle', 'popup')); await pause(400);
    check('of several each click puts one in, or takes it out and plays nothing', four.join(' ') === 'peekaboo,topple,colorcycle,popup popup true' && picks().idle.join() === 'peekaboo,topple,colorcycle' && !asked.length, { four, idle: picks().idle, asked });

    // It moves while it's pointed at.
    const one = me.one(`${tile('idle', 'topple')} canvas`), over = type => me.one(tile('idle', 'topple')).dispatchEvent(new PointerEvent(type, { bubbles: type === 'pointerover', pointerType: 'mouse' }));
    await until(() => drawn(me) === 6);
    const still = picture(one), looks = new Set();
    over('pointerover'); const began = performance.now(); let moved = 0;
    await until(() => { looks.add(picture(one)); if (looks.size > 1) moved ||= performance.now() - began; return looks.size > 8; }, 5000);
    me.one('.ed-tiles').dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' })); await pause(200);
    const after = picture(one); await pause(300);
    check('a tile moves while the pointer is on it, and then stands as before', looks.size > 8 && after === still && picture(one) === still, { ms: Math.round(moved), looks: looks.size });

    // Something it lacks.
    await me.click(attack); const steps = me.told.length;
    check('a move it has no arms for is gray, with its name and what it needs', me.one(tile('attack', 'sword')).matches('.ed-gray') && me.one(tile('attack', 'sword')).textContent === 'Sword swingNeeds arms', { said: me.one(tile('attack', 'sword')).textContent });
    await me.click(tile('attack', 'sword'));
    check('a click on it leads to where arms are added, and adds none', card().chosen === 'tab:body' && me.one('[data-focus="known:arms"]').getAttribute('aria-expanded') === 'true' && me.on() === me.one('[data-focus="known:arms"]') && me.told.length === steps, { on: me.on()?.dataset.focus });
    await me.click('[data-focus="ready:arms:block"]'); await me.click(tab('moves'));
    await until(() => me.one(tile('attack', 'sword')) && !me.one('.ed-gray')); await me.click(tile('attack', 'sword'));
    check('with arms it can be picked', picks().attack === 'sword' && !me.one('.ed-gray'));
    await me.click(tab('body')); if (me.one('[data-focus="known:arms"]').getAttribute('aria-expanded') !== 'true') await me.click('[data-focus="known:arms"]');
    await me.click('[data-focus="known:arms:none"]'); await me.click(tab('moves')); await until(() => words('attack'));
    check('without them again the pick waits, and the row says so', picks().attack === 'sword' && words('attack') === 'Sword swing: needs arms. Until then: Stomp.' && on().join() === 'move:attack:stomp' && me.one(tile('attack', 'sword')).matches('.ed-gray.ed-waits'), { words: words('attack'), on: on() });

    // With the pointer: what everyone does, or one of three. There is one in each picture, and the preview shows one of its own
    // until the person's is over it.
    const has = (one, hex) => { const { data } = one.getContext('2d').getImageData(0, 0, one.width, one.height), [r, g, b] = rgb(hex).split(',').map(Number); let n = 0; for (let i = 0; i < data.length; i += 4) n += data[i] === r && data[i + 1] === g && data[i + 2] === b && data[i + 3] === 255; return n; };
    const pointer = '[data-focus="moment:pointer"]', arrow = () => me.one('iframe').contentDocument.getElementById('pointer'), told = me.told.length;
    await me.click(pointer); await until(() => drawn(me) === 4);
    const arrows = me.all('.ed-tile canvas').map(one => has(one, '#1b1d22'));
    check('with the pointer: four tiles, each with one in its picture, none behind "More", and no word about a switch nobody told it of', me.all('.ed-tile b').map(one => one.textContent).join() === 'Jumps up at it,Chases pointer,Catches pointer,Plays fetch' && arrows.every(n => n > 20) && !me.one('.ed-more') && on().join() === 'move:pointer:plain' && !words('pointer'), { names: me.all('.ed-tile b').map(one => one.textContent), arrows, on: on(), words: words('pointer') });
    asked.length = 0; await me.click(tile('pointer', 'nekochase'));
    const there = await until(() => !arrow().hidden), stage = me.one('.ed-stage'), b = stage.getBoundingClientRect(), inFrame = arrow().getBoundingClientRect(), over2 = (type, x, y) => stage.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerType: 'mouse' }));
    check('a click picks one, in one step, and the preview plays it with a pointer that is all in it', there && asked.join() === 'pointer' && picks().pointer === 'nekochase' && me.told.length === told + 1 && me.one(`${pointer} small`).textContent === 'Chases pointer' && inFrame.left >= 0 && inFrame.right <= b.width && inFrame.top >= 0 && inFrame.bottom <= b.height, { there, asked, picks: picks(), place: [inFrame.left, inFrame.top].map(Math.round) });
    over2('pointermove', b.left + 30, b.top + 40); const own = await until(() => arrow().hidden, 2000);
    over2('pointerleave', b.left - 5, b.top + 40); const back = await until(() => !arrow().hidden, 2000);
    check('the person’s own takes its place while it is over the preview', own && back, { own, back });
    await me.click(tile('pointer', 'plain'));
    check('and what everyone does is no pick', !('pointer' in picks()) && on().join() === 'move:pointer:plain' && me.told.length === told + 2, { picks: picks(), on: on() });
    await me.key('z', { metaKey: true }); await me.key('z', { metaKey: true }); await me.click(attack);

    // Coloring with a row open: the pictures are made again, and none of it holds the page up.
    await until(() => drawn(me) === 6 && me.all('.ed-tile canvas').every(picture)); await pause(200);
    const before = me.all('.ed-tile canvas').map(picture), changed = () => me.all('.ed-tile canvas').every((one, i) => picture(one) !== before[i]); running.heard.length = 0;
    await me.color(RED); for (let c = 5; c < 11; c++) { await me.stroke([[c, 7], [c, 8]]); await pause(60); }
    const during = running.heard.length, renewed = await until(changed); await pause(400);
    const holds = running.heard.toSorted((a, b) => b - a);
    check('after coloring the open row has new pictures, and what comes holds the page for a few ms at most', renewed && holds.length >= 5 && holds[Math.floor(holds.length / 20)] <= 8, { ms: Math.round(holds[0] * 10) / 10, during, came: holds.length });

    // The end of it.
    await me.click(attack); await until(() => !running.workers.size, 5000);
    check('the worker ends soon after the row is closed', !running.workers.size);
    await me.click(sleep); await pause(50); me.close();
    check('and at once with the editor', !running.workers.size && !place.childElementCount);

    // The same move on the same drawing gives the same picture, whatever was made in between.
    const { source } = me.told.at(-1), design = (await import('/maker/plans/free.js')).build(source, { name: '' }).design, worker = new Worker('/maker/film-worker.js', { type: 'module' });
    let film = 0, hear = null; const said = () => new Promise(done => { hear = done; });
    worker.onmessage = ({ data }) => { if (!data.alive) hear(data); };
    const able = await said(), take = async (as, id) => { const answer = said(); worker.postMessage({ film: ++film, drawing: 1, design: JSON.stringify(design), move: { as, id }, width: 256, height: 128, within: 176, live: false }); const got = await answer; return got.image && new Uint8Array(got.image).join(); };
    const other = [], list = [['sleep', 'dreamcloud'], ['attack', 'stomp'], ['idle', 'colorcycle'], ['travel', 'general'], ['walk', 'roll']];
    for (const [as, id] of list) { const a = await take(as, id); await take('attack', 'burrow'); if (!a || await take(as, id) !== a) other.push(id); }
    // Two arms that differ, a mouth and a ready shape: all of it is in the pictures.
    const lacks = [], { block } = await (await fetch('/maker/shapes.json')).json(), { build } = await import('/maker/plans/free.js'), { cleanSource } = await import('/maker/source.js'), LEFT = '#c01a55', RIGHT = '#1ac055', MOUTH = '#5511c0';
    const shaped = build(cleanSource({ ...block, picks: {}, colors: { ...block.colors, X: MOUTH }, front: { ...block.front, art: block.front.art.map((row, r) => (r === 12 ? `${row.slice(0, 9)}XX${row.slice(11)}` : row)), mouth: [9, 12, 10, 12],
      arms: { how: 'added', style: 'block', row: 10, width: 2, length: 3, color: LEFT, hand: LEFT, right: { length: 5, color: RIGHT, hand: RIGHT } } } }), { name: '' }).design;
    for (const [as, id] of [['stand', null], ['hop', null], ['idle', 'topple'], ['pointer', 'pointertag']]) {
      const answer = said(); worker.postMessage({ film: ++film, drawing: 2, design: JSON.stringify(shaped), move: { as, id }, width: 256, height: 128, within: 176, live: false });
      const { image } = await answer, canvas = Object.assign(document.createElement('canvas'), { width: 256, height: 128 });
      if (image) canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(image), 256, 128), 0, 0);
      const counts = [LEFT, RIGHT, MOUTH].map(hex => has(canvas, hex));
      if (!image || counts.some(n => n < 8) || counts[1] <= counts[0] * 1.2) lacks.push(`${as} ${id}: ${counts}`);
    }
    check('two arms that differ, a mouth and a ready shape are in the pictures', !lacks.length, { lacks });
    worker.terminate();
    check('a move filmed twice gives the same picture, dot for dot, whatever was filmed between', able.ready && !other.length, { other });

    // With less motion in the system nothing moves by itself, but a click still plays the move.
    const media = window.matchMedia; window.matchMedia = query => (/reduced-motion/.test(query) ? { matches: true, addEventListener() {}, removeEventListener() {} } : media.call(window, query));
    try {
      const calm = open({ source: bare }); await ready(calm); await calm.click(tab('moves')); await calm.click('[data-focus="moment:idle"]'); await until(() => drawn(calm) === 6);
      const canvas = calm.one(`${tile('idle', 'topple')} canvas`), stands = picture(canvas); calm.one(tile('idle', 'topple')).dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' })); await pause(900);
      check('with less motion set a tile stands still under the pointer', drawn(calm) === 6 && picture(canvas) === stands);
      calm.close();
    } finally { window.matchMedia = media; }

    // Whether it plays with the pointer by itself is a switch on its page: where the host says that is off, the open row does too.
    for (const [isOn, text] of [[() => false, '“Pointer play” is off. You can switch it on under “Free time” on its page.'], [() => true, '']]) {
      const hosted = open({ source: bare, isOn }); await hosted.click(tab('moves')); await until(() => hosted.one(`${sleep} small`).textContent);
      const closed = hosted.one('.ed-known[data-part="pointer"] > .ed-words').textContent; await hosted.click(pointer); await until(() => hosted.one(tile('pointer', 'fetchball'))); await hosted.click(tile('pointer', 'fetchball'));
      const says = hosted.one('.ed-known[data-part="pointer"] > .ed-words');
      check(`its switch is ${text ? 'off: that is said, and where it is' : 'on: nothing is said'}`, !closed && says.textContent === text && says.hidden === !text && hosted.now().source.picks.pointer === 'fetchball', { closed, says: says.textContent });
      hosted.close();
    }

    // Without a worker there are names, and everything else works.
    const real = window.Worker; let tries = 0;
    for (const [how, broken] of Object.entries({ 'there is none': class { constructor() { tries++; throw new Error('none'); } }, 'it can’t load': class extends real { constructor(url, options) { tries++; super(new URL('/maker/nowhere.js', location.href), options); } } })) {
      window.Worker = broken; tries = 0;
      try {
        const plain = open({ source: bare }); await ready(plain); await plain.click(tab('moves')); await plain.click(sleep); await until(() => plain.one('.ed-names')); await until(() => plain.one('.ed-tile b').textContent);
        await plain.click(tile('sleep', 'dig')); await plain.click('[data-focus="moment:idle"]'); await pause(100);
        check(`no pictures because ${how}: names, and picking works`, plain.one('.ed-names') && plain.all('.ed-tile').length === 6 && !drawn(plain) && plain.now().source.picks.sleep === 'dig' && tries === 1, { tries, tiles: plain.all('.ed-tile').length });
        plain.close();
      } finally { window.Worker = real; }
    }
  },

  // The switch Squishy: a press lets it hop once on the spot, and its body gets flatter and taller only while that is on.
  // Measure the body's dark stripes in the preview's own picture. A legless companion's landing splash
  // can cover the bottom of a stripe down its middle, so mark its sides, clear of the splash.
  async squishy() {
    for (const [kind, high] of [['legs', 7], ['noLegs', 8], ['floats', 8]]) {
      const row = kind === 'noLegs' ? '....KBBBBBBK....' : '....BBBKKBBB....';
      const none = { how: 'none' }, blank = Array(3).fill('.'.repeat(16)), art = [...blank, ...Array(high).fill(row), ...Array(kind === 'legs' ? 2 : 0).fill('....BB....BB....'), ...blank];
      const legs = kind === 'legs' ? { how: 'painted', boxes: [[4, 10, 5, 11], [10, 10, 11, 11]] } : none, letters = { eyes: none, legs, arms: none };
      let loaded = false;
      const hear = ({ data }) => { loaded ||= data?.type === 'ready'; };
      window.addEventListener('message', hear);
      const me = open({ source: { ...lettersSource(art, letters), kind, ...(kind === 'floats' && { height: 3 }) } }), frameOf = () => me.one('iframe'), toggle = () => me.one('[data-focus="about:squishy"]'), plays = [];
      await until(() => loaded);
      window.removeEventListener('message', hear);
      frameOf().contentWindow.addEventListener('message', ({ data }) => { if (data.type === 'play') plays.push(data.key); });
      frameOf().contentWindow.postMessage({ stage: Number(new URL(frameOf().src).hash.slice(1)), type: 'tour', on: false }, location.origin);
      await ready(me);
      const stripe = () => {
        const canvas = frameOf().contentDocument.getElementById('canvas'), { width, height } = canvas, { data } = canvas.getContext('2d').getImageData(0, 0, width, height);
        let [left, top, right, bottom] = [width, height, -1, -1];
        for (let i = 0, y = 0; y < height; y++) for (let x = 0; x < width; x++, i += 4) if (data[i + 3] === 255 && Math.abs(data[i] - 27) < 5 && Math.abs(data[i + 1] - 42) < 5 && Math.abs(data[i + 2] - 64) < 5) { left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y); }
        return right < 0 ? null : { high: bottom + 1 - top, bottom, middle: (left + right + 1) / 2 };
      };
      // (As it comes it hops for joy, on a slow machine for longer: where it stands is known once it hasn't moved for a while.)
      await pause(1200);
      for (let was = '', calm = performance.now(), most = calm + 15000; performance.now() < most && performance.now() - calm < 400;) { await new Promise(done => requestAnimationFrame(done)); const now = JSON.stringify(stripe()); if (now !== was || now === 'null') { was = now; calm = performance.now(); } }
      const still = stripe(), square = still.high / high;
      // What is seen for a while from now on: the heights in squares, how far it went up, how often, and how far aside (while it
      // is as high as it stands: a body that is one square wider has its middle elsewhere).
      // It ends when it has been up and has stood still for half a second, or after `most` ms, but not while it still moves. `frames` says
      // how many pictures of it were seen: in a few the hop can be missed.
      const watched = async (does, most = 2500) => {
        // (On a slow machine what it did before can still be going on.)
        for (let calm = performance.now(), most = calm + 5000; performance.now() < most && performance.now() - calm < 400;) { await new Promise(done => requestAnimationFrame(done)); const now = stripe(); if (now?.high !== still.high || now.bottom !== still.bottom) calm = performance.now(); }
        const heights = new Set(), from = plays.length;
        let up = 0, aside = 0, ups = 0, inAir = false, frames = 0;
        await does();
        const end = performance.now() + most, goesOn = (now, moved) => (now < end ? !ups || now - moved <= 500 : now < end + 5000 && now - moved <= 500);
        for (let moved = -Infinity; goesOn(performance.now(), moved);) {
          await new Promise(done => requestAnimationFrame(done));
          frames++;
          const now = stripe();
          if (!now) continue;
          const rows = (still.bottom - now.bottom) / square, air = rows >= 1;
          if (rows || now.high !== still.high) moved = performance.now();
          heights.add(Math.round(10 * now.high / square) / 10); up = Math.max(up, rows); if (now.high === still.high) aside = Math.max(aside, Math.abs(now.middle - still.middle) / square);
          if (air && !inAir) ups++;
          inAir = air;
        }
        return { heights: [...heights].sort((a, b) => a - b), up, ups, aside, frames, plays: plays.slice(from).join(), on: toggle().getAttribute('aria-checked') };
      };
      const press = () => me.click('[data-focus="about:squishy"]'), once = seen => seen.plays === 'hop' && seen.ups === 1 && seen.up >= 2 && seen.aside <= 0.5, same = seen => seen.heights.every(now => Math.abs(now - high) * square < Math.min(2.5, square - 0.5));   // (between two pixels its upper and its lower edge are drawn soft, and aren't counted: a pixel each. Squished it's a whole square)
      check(`${kind}: it is squishy from the start, and stands still`, toggle().getAttribute('aria-checked') === 'true' && !me.now().source.firm && Number.isInteger(square), { square, still });
      const off = await watched(press);
      check(`${kind}: switched off it hops once on the spot, always as high as it is`, once(off) && same(off) && off.on === 'false' && me.now().source.firm === true, off);
      const on = await watched(press);
      check(`${kind}: switched on it hops once on the spot, flatter and taller`, once(on) && on.heights[0] <= high - 1 && on.heights.at(-1) >= high + 1 && on.on === 'true' && !me.now().source.firm, on);
      if (kind !== 'legs') { me.close(); continue; }           // (which presses count is the same for all of them)
      const undone = await watched(() => me.key('z', { metaKey: true }), 1200), again = await watched(() => me.key('z', { metaKey: true, shiftKey: true }), 1200);
      check('Undo and Redo switch it, and nothing hops', undone.on === 'false' && again.on === 'true' && [undone, again].every(seen => !seen.plays && !seen.ups && same(seen)), { undone, again });
      const steps = me.told.length, two = await watched(() => { toggle().click(); toggle().click(); }), three = await watched(() => { for (let i = 0; i < 3; i++) toggle().click(); });
      check('two or three quick presses are one hop, as the last one left it', me.told.length === steps + 5 && once(two) && two.on === 'true' && two.heights[0] < high && once(three) && three.on === 'false' && same(three), { two, three });
      me.close();
    }
  },

  // Said by the host, and by the preview.
  async words() {
    const failed = open({ source: emptySource('legs', 16, 16), host: async () => false });
    const errors = [], watch = new MutationObserver(changes => {
      for (const change of changes) for (const node of change.addedNodes) errors.push(node.textContent);
    });
    watch.observe(failed.one('.ed-bar [role="alert"]'), { childList: true });
    for (const x of [1, 2]) {
      await failed.stroke([[x, 1]]);
      await failed.key('m'); await failed.key('m');
    }
    watch.disconnect();
    check('each failed save is said at once, just once', errors.join() === 'Not kept,Not kept', { errors });
    failed.close();
    let fail;
    const phone = open({ size: [360, 600], double: true, source: lettersSource(FIGURE), host: () => new Promise((_, no) => { fail = no; }) });
    const fits = () => phone.all('.ed-bar button, .ed-name, .ed-state').every(el => {
      const b = el.getBoundingClientRect();
      return b.left >= 0 && b.right <= 360 && b.bottom <= phone.one('.ed-body').getBoundingClientRect().top;
    });
    await phone.stroke([[2, 1]]);
    check('the bar fits while keeping the draft at double text', await until(() => phone.one('.ed-state').textContent === 'Keeping…') && fits());
    fail(new Error('No room on the disk for another copy of this companion.'));
    await frame();
    const error = phone.one('.ed-state');
    check('a long error wraps and leaves room for Use it', fits() && error.scrollWidth <= error.clientWidth && error.offsetHeight > 40);
    for (const kept of [true, false]) {
      phone.editor.kept(kept);
      check('the bar fits at double text after saving', fits(), { kept });
    }
    phone.close();
    let answer = null;
    const me = open({ source: emptySource('legs', 16, 16), host: () => new Promise((done, fail) => { answer = { done, fail }; }) });
    const said = () => me.one('.ed-state').textContent;
    await me.stroke([[4, 4], [7, 8]]);
    check('until the draft is kept, it says that it is being kept', await until(() => said() === 'Keeping…', 2000), { said: said() });
    answer.fail(new Error('No room on the disk')); await frame();
    check('when it can’t be, it says so in the host’s words', said() === 'Not kept: No room on the disk', { said: said() });
    const { done: late } = (await me.stroke([[4, 5]]), answer);
    await me.stroke([[4, 9]]);
    late(); await frame();
    const early = said();
    answer.done(); await frame();
    check('only the newest answer counts', early !== 'Draft kept' && said() === 'Draft kept', { early, said: said() });
    me.send('pointerdown', [9, 9]); me.send('pointerup', [9, 9]);
    const next = said();
    await until(() => said() === 'Keeping…', 2000);
    check('“Draft kept” goes the moment there is something newer', next === '' && said() === 'Keeping…', { next, said: said() });
    await me.stroke([[6, 9]]); answer.done(false); await frame();
    const isnt = said();
    me.editor.kept(true);
    const later = said();
    await me.stroke([[7, 9]]); answer.done(null); await frame();
    check('the host can say that it isn’t kept, that it is after all, and nothing', isnt === 'Not kept' && later === 'Draft kept' && said() === '', { isnt, later, said: said() });
    me.close(); await pause(250);
    const before = running.timers.size, short = open({ source: emptySource('legs', 16, 16), host: () => new Promise(() => {}) });
    await short.stroke([[4, 4]]); short.close(); await pause(200);   // (less than it waits before it says “Keeping…”)
    check('closed while a draft is being kept, no timer is left', running.timers.size <= before, { before, after: running.timers.size });

    const thin = open({ source: emptySource('noLegs', 16, 16) });
    await thin.stroke([[2, 8], [7, 8]]);
    const words = () => thin.one('.ed-preview > .ed-words').textContent, inside = () => thin.one('.ed-cover').textContent, use = () => thin.one('[data-focus="use"]');
    check('what is only a line is told so in the preview’s place, and can’t be used', await until(() => inside().startsWith('It’s only one square thick')) && !thin.one('.ed-cover').hidden && !words() && use().getAttribute('aria-disabled') === 'true' && use().title === inside(), { said: inside() });
    await thin.stroke([[2, 9], [7, 9]]); await thin.stroke([[2, 10], [7, 10]]);
    check('a bit more, and it moves', await ready(thin) && words().startsWith('It can’t blink yet.') && !use().hasAttribute('aria-disabled'), { said: words() });
    thin.close();

    // A drawing the check doesn't let through: the last good one goes on, and only that one is said to be wrong.
    const picky = open({ source: emptySource('noLegs', 16, 16), check: async design => { if (Object.values(design.body.palette).some(color => color.toLowerCase() === '#e5484d')) throw Object.assign(new Error('no'), { code: 'test' }); return checkDesign(design); } });
    await picky.stroke([[2, 4], [7, 4]]); await picky.stroke([[2, 5], [7, 5]]); await picky.stroke([[2, 6], [7, 6]]);
    await ready(picky);
    await picky.color(RED); await picky.stroke([[2, 7], [7, 7]]);
    const wrong = 'Something about this companion doesn’t work. Undo the last change.', tells = () => picky.one('.ed-preview > .ed-words').textContent;
    check('a drawing that is refused is said to be wrong, and the last good one stays', await until(() => tells() === wrong) && picky.one('.ed-cover').hidden && picky.one('[data-focus="use"]').getAttribute('aria-disabled') === 'true', { said: tells() });
    await picky.key('z', { metaKey: true });
    check('undone, all is well again', await until(() => tells().startsWith('It can’t blink yet.') && !picky.one('[data-focus="use"]').hasAttribute('aria-disabled')), { said: tells() });
    picky.close();
  },

  // Everything that can happen while something else is going on: with a pointer held on the grid, whatever is done with
  // the other hand first keeps what is there, as one step, and the pointer then does nothing until it's pressed again.
  // (Every action with everything that can be open: tools/editor-open.test.mjs. This is whether the page asks for it.)
  async meanwhile() {
    let source = paint(paint(emptySource('noLegs', 12, 12), 'front', [3, 4, 5].flatMap(r => [3, 4, 5].map(c => [c, r])), BLUE), 'front', [[0, 11]], RED);
    const finger = { pointer: 'touch' }, press = selector => me => { const el = me.one(selector); if (!el) throw new Error(`nothing at ${selector}`); el.click(); };
    const HELD = {
      'a stroke': { begin(me) { me.send('pointerdown', [1, 1]); me.send('pointermove', [4, 1]); }, on: [8, 9], end: [8, 9], left: rows => rows[1] === '.BBBB.......' },
      'a finger’s stroke': { with: finger, begin(me) { me.send('pointerdown', [1, 1], finger); me.send('pointermove', [4, 1], finger); }, on: [8, 9], end: [8, 9], left: rows => rows[1] === '.BBBB.......' },
      'a selection that is dragged': { async begin(me) { await me.key('s'); await me.stroke([[3, 3], [5, 5]]); me.send('pointerdown', [4, 4]); me.send('pointermove', [6, 7]); }, on: [1, 1], end: [1, 1], left: rows => rows[3] === '............' && rows[8] === '.....BBB....' },
    };
    const MEANWHILE = {
      'the key E': me => me.key('e'), 'the key M': me => me.key('m'), 'Undo by key, then Redo': async me => { await me.key('z', { metaKey: true }); await me.key('z', { metaKey: true, shiftKey: true }); },
      'the tool Fill': press('[data-focus="tool:fill"]'), 'the mirror': press('[data-focus="tool:mirror"]'), 'the side view': press('[data-focus="view:side"]'), 'the size': press('[data-focus="size"]'),
      'another color': press(`[data-color="${RED}"]`), 'the chooser for a color': press('.ed-color.on'), 'the chooser for a new color': press('.ed-plus'),
      'another kind of body': press('[data-focus="kind:floats"]'), 'Squishy': press('[data-focus="about:squishy"]'), 'seen from the side': press('[data-focus="about:faces"]'),
      'a finger on Undo, then on Redo': me => { for (const which of ['undo', 'redo']) { me.one(`[data-focus="${which}"]`).dispatchEvent(new PointerEvent('pointerdown', { pointerId: 7, pointerType: 'touch', isPrimary: false, bubbles: true, cancelable: true })); press(`[data-focus="${which}"]:enabled`)(me); } },
      'a letter of its name': me => { const field = me.one('.ed-name'); field.focus(); field.value = 'B'; field.dispatchEvent(new Event('input', { bubbles: true })); },
      'Back': press('[data-focus="back"]'), 'Use it': press('[data-focus="use"]'), 'the host asks for it': me => { me.asked = me.editor.now().source; },
      'a finger on the tools': me => me.one('.ed-rail').dispatchEvent(new PointerEvent('pointerdown', { pointerId: 7, pointerType: 'touch', isPrimary: false, bubbles: true, cancelable: true, composed: true })),
      'a finger beside the editor': () => document.body.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 7, pointerType: 'touch', isPrimary: false, bubbles: true, cancelable: true })),
      'the window goes to the back': () => window.dispatchEvent(new Event('blur')), 'the pointer isn’t held any more': (me, more) => me.send('lostpointercapture', [4, 1], more),
      'Enter': me => me.key('Enter'), 'the editor is closed': me => me.close(),
    };
    for (const [what, { begin, on, end, left, with: more }] of Object.entries(HELD)) {
      const bad = [];
      for (const [does, act] of Object.entries(MEANWHILE)) {
        const me = open({ source });
        try {
          await frame();
          if (me.one('[data-focus="tool:mirror"]').getAttribute('aria-pressed') === 'true') await me.key('m');
          if (me.one('.ed-color.on').dataset.color !== BLUE) await me.color(BLUE);
          await begin(me);
          if (me.told.length) bad.push(`${does}: kept before it was over`);
          await act(me, more); await frame();
          const kept = me.told.some(({ source: of }) => left(of.front.art.map(row => row.replace(/[^.]/g, ch => (of.colors[ch] === BLUE ? 'B' : 'R')))));
          if (!kept) bad.push(`${does}: lost`);
          const steps = me.told.length;
          if (me.paper()) { me.send('pointermove', on, more); me.send('pointerup', end, more); await frame(); }
          if (me.told.length !== steps) bad.push(`${does}: the pointer went on`);
        } catch (e) { bad.push(`${does}: ${e.message}`); }
        me.close();
      }
      check(`in the middle of ${what}, whatever is done keeps it, and ends it`, !bad.length, { bad });
    }

    // A color that is being changed: what is done beside it keeps the color, and a stroke from before stays.
    const me = open({ source });
    await frame(); if (me.one('[data-focus="tool:mirror"]').getAttribute('aria-pressed') === 'true') await me.key('m');
    await me.color(BLUE);
    me.send('pointerdown', [8, 8]); me.send('pointermove', [10, 8]);
    me.one('.ed-color.on').click(); await frame();
    const type = async (of, hex) => { const field = of.one('.ed-code'); field.value = hex; field.dispatchEvent(new Event('input', { bubbles: true })); await frame(); };
    await type(me, '#e5484d');
    me.send('pointerup', [10, 8]); await frame();
    const shows = seen(me, [9, 8]);
    me.one('[data-focus="chooser:done"]').click(); await frame();
    check('a stroke that was under way when the chooser opened isn’t lost, and gets the new color too', shows === '229,72,77' && letters(me)[8] === '........RRR.' && letters(me)[3] === '...RRR......', { shows, row: letters(me)[8] });
    await me.key('z', { metaKey: true }); 
    check('undone, only the color is the old one', letters(me)[8] === '........BBB.', { row: letters(me)[8] });
    await me.color(BLUE); me.one('.ed-color.on').click(); await frame();
    window.dispatchEvent(new Event('blur')); await frame();
    const stays = !!me.one('.ed-chooser');
    await type(me, '#96d35f'); await me.stroke([[0, 0]]);
    check('a chooser stays while nothing is changed in it, and a stroke closes it and keeps its color', stays && !me.one('.ed-chooser') && Object.values(me.now().source.colors).includes('#96d35f') && me.now().source.front.art[0][0] !== '.', { stays });
    me.close();

    // The window gets another size in the middle of a stroke, or what is around the grid moves it: the pointer stays where
    // it is, and that is another square now.
    const CHANGES = { 'in a window of another size': () => { place.style.width = '760px'; place.style.height = '462px'; }, 'on a grid that is somewhere else': () => { place.style.marginTop = '130px'; } };
    for (const [where, change] of Object.entries(CHANGES)) for (const [hand, more] of [['', {}], [' of a finger', finger]]) {
      const bad = [], seenThen = [];
      for (const goesOn of [false, true]) {
        const small = open({ source });
        await frame();
        if (small.one('[data-focus="tool:mirror"]').getAttribute('aria-pressed') === 'true') await small.key('m');
        await small.color(BLUE);
        small.send('pointerdown', [1, 1], more); small.send('pointermove', [4, 1], more);
        const spot = small.at([4, 1]), before = lettersOf(source);
        change(); await pause(120); await frame();
        seenThen.push(seen(small, [3, 1]));
        const moved = small.at([4, 1]);
        if (Math.hypot(moved.clientX - spot.clientX, moved.clientY - spot.clientY) < 20) bad.push('the grid is where it was');
        if (goesOn) for (const by of [3, 90, 180]) small.send('pointermove', null, { ...more, spot: { clientX: spot.clientX + by, clientY: spot.clientY + by } });
        small.send('pointerup', null, { ...more, spot }); await frame();
        const rows = letters(small);
        if (small.told.length !== 1 || !same(rows, before.map((row, r) => (r === 1 ? '.BBBB.......' : row)))) bad.push(`${goesOn ? 'moved on' : 'let go'}: ${rows.join('/')}`);
        small.close(); place.style.marginTop = '';
      }
      check(`${where} the stroke${hand} that is under way still shows, and is what was colored until then`, seenThen.every(color => color === '61,180,245') && !bad.length, { seenThen, bad });
    }
    // In this window the line over the grid is lower with a selection than without: a press beside it moves the grid a bit.
    const low = open({ source, size: [700, 520] }), top = () => Math.round(low.paper().getBoundingClientRect().top), tops = [];
    await frame(); await low.key('s');
    await low.stroke([[3, 3], [5, 5]]); tops.push(top());
    low.send('pointerdown', [8, 8]); low.send('pointermove', [9, 9]); await frame(); tops.push(top()); low.send('pointermove', [10, 10]); low.send('pointerup', [10, 10]); await frame();
    const wide = parseFloat(low.one('.ed-frame').style.width) / parseFloat(low.paper().style.getPropertyValue('--sq')), another = !low.one('.ed-frame').hidden;
    const { clientX, clientY } = low.at([2, 9]), click = { spot: { clientX, clientY: clientY - 9 } };
    low.send('pointerdown', null, click); await frame(); low.send('pointerup', null, click); await frame();
    check('a press that moves the grid itself goes on, and a click beside a selection only gives it up', tops[0] !== tops[1] && another && wide === 3 && low.one('.ed-frame').hidden, { tops, another, wide, still: !low.one('.ed-frame').hidden });
    low.close();
  },

  // Checks that answer late: only the newest drawing counts, for the preview and for “Use it”.
  async late() {
    for (const moved of [false, true]) {
      const small = open({ size: [360, 600] }), name = small.one('.ed-name');
      const file = new File([await (await fetch('/companions/bit/stills.png')).blob()], 'bit.png', { type: 'image/png' });
      const bytes = file.arrayBuffer(), wait = Promise.withResolvers();
      file.arrayBuffer = () => wait.promise;
      small.one('.ed-start').dispatchEvent(new CustomEvent('companions:picture', { detail: file }));
      if (moved) { name.focus(); name.value = 'Bit'; name.setSelectionRange(1, 1); }
      wait.resolve(await bytes);
      await until(() => small.one('[data-focus="picture:go"]'));
      await frame();
      const go = small.one('[data-focus="picture:go"]'), b = go.getBoundingClientRect();
      if (moved) check('opening a picture leaves the caret in the name', small.on() === name && name.selectionStart === 1);
      else check('Go on has the keyboard and is in sight', small.on() === go && b.bottom <= 600 && b.top >= small.one('.ed-body').getBoundingClientRect().top, { top: b.top, bottom: b.bottom });
      small.close();
    }
    let waiting = [], slow = false;
    const later = design => new Promise((done, fail) => { const go = () => checkDesign(design).then(done, fail); if (slow) waiting.push(go); else go(); });
    const answer = async () => { const all = waiting; waiting = []; for (const go of all) go(); await pause(60); await frame(); };
    let source = emptySource('noLegs', 12, 12);
    for (let r = 4; r < 9; r++) source = paint(source, 'front', [3, 4, 5, 6, 7, 8].map(c => [c, r]), BLUE);
    const me = open({ source, check: later });
    await ready(me);
    slow = true;
    const pressed = me.now().source, use = () => me.one('[data-focus="use"]');
    use().click(); await frame();
    me.send('pointerdown', [1, 1]); me.send('pointermove', [1, 3]);
    const busy = use().getAttribute('aria-busy') === 'true' && use().getAttribute('aria-disabled') === 'true';
    const using = me.editor.using(); let over = false; using?.then(() => { over = true; });
    use().click();                                             // (pressed twice)
    await pause(50); const isTold = !!using && !over && me.editor.using() === using;
    slow = false; await answer(); await until(() => me.done.length, 1000); await using;
    check('until then the host is told that it’s under way', isTold && over && !me.editor.using(), { isTold, over });
    check('“Use it” hands over what was there when it was pressed, once, and can’t be pressed meanwhile', busy && me.done.length === 1 && me.done[0].source === pressed, { busy, done: me.done.length });
    me.send('pointermove', [1, 5]); me.send('pointerup', [1, 5]); await frame();
    check('a stroke that was begun while it was checked goes on, and is a step like any other', me.told.length === 1 && [1, 2, 3, 4, 5].every(r => me.told[0].source.front.art[r][1] !== '.'), { told: me.told.length });
    await pause(300);                                          // (the preview has it too)
    slow = true;
    const second = me.now().source;
    use().click(); await frame();
    await me.key('e'); me.one('[data-focus="tip:3"]').click(); await frame();
    for (let r = 1; r < 12; r += 3) await me.stroke([[0, r], [11, r]]);
    slow = false; await answer(); await answer();
    check('... also when nothing is left on the grid by then', me.done.length === 2 && me.done[1].source === second && painted(me) === 0 && !use().hasAttribute('aria-busy'), { done: me.done.length, painted: painted(me) });
    me.close();

    // The host takes a while with it.
    let ends = null, times = 0;
    const slowly = open({ source, onDone: () => { times++; return new Promise(done => { ends = done; }); } }), button = () => slowly.one('[data-focus="use"]');
    await ready(slowly);
    button().click(); await until(() => times, 1000); button().click(); await slowly.stroke([[1, 1]]); button().click(); await pause(100);
    const during = { times, busy: button().getAttribute('aria-busy') === 'true', colored: slowly.told.length };
    ends(); await pause(50);
    check('until the host is done the button is busy, and coloring goes on', during.times === 1 && during.busy && during.colored === 1 && !button().hasAttribute('aria-busy') && !button().hasAttribute('aria-disabled'), during);
    slowly.close();

    // A ready shape, used just as it is: Undo leads back to the first question only before and after that.
    const shape = open({ onDone: () => new Promise(done => { ends = done; }) }), undo = () => shape.one('[data-focus="undo"]');
    await shape.templates(); await shape.click('[data-shape]'); await ready(shape);
    const could = !undo().disabled;
    ends = null; await shape.click('[data-focus="use"]'); await until(() => ends, 1000);
    const locked = undo().disabled; await shape.key('z', { metaKey: true });
    const stays = !!shape.one('.ed-paper') && !shape.one('.ed-start');
    ends(); await until(() => !undo().disabled, 1000);
    const again = !undo().disabled; if (shape.one('.ed-paper')) await shape.click('[data-focus="undo"]');
    check('while a shape is being used Undo doesn’t lead back to the first question; after that it does', could && locked && stays && again && shape.one('.ed-start'), { could, locked, stays, again });
    shape.close();

    // An edit whose check is still on its way when the next one can't be built.
    const two = open({ source, check: later }), stage = () => two.one('iframe').contentWindow;
    await ready(two);
    const sent = [], put = stage().postMessage.bind(stage());
    stage().postMessage = (data, ...more) => { if (data.type === 'design') sent.push(data.design); put(data, ...more); };
    slow = true;
    await two.color(RED); await two.stroke([[5, 5]]);
    check('(the check of an edit waits)', await until(() => waiting.length, 2000));
    await two.key('e'); two.one('[data-focus="tip:3"]').click(); await frame();
    await two.stroke([[0, 6], [11, 6], [11, 7], [0, 7]]);      // (one row is left: too thin)
    const rows = letters(two).filter(row => /[^.]/.test(row)).length;
    await pause(120);
    slow = false; await answer(); await pause(400);
    check('an earlier edit isn’t shown any more once the newest can’t be built', rows === 1 && !sent.length && two.one('[data-focus="use"]').getAttribute('aria-disabled') === 'true', { sent: sent.length, rows });
    two.close();

    // The check of an edit answers right after the next stroke, before anything new is built.
    const soon = open({ source, check: later }), sentTo = [], page = () => soon.one('iframe').contentWindow;
    await ready(soon);
    const give = page().postMessage.bind(page());
    page().postMessage = (data, ...more) => { if (data.type === 'design') sentTo.push(JSON.stringify(data.text).includes(RED) ? 'red' : 'blue'); give(data, ...more); };
    await soon.key('e'); soon.one('[data-focus="tip:3"]').click(); await frame();
    slow = true;
    await soon.stroke([[3, 4]]);
    const waits = await until(() => waiting.length, 2000);
    for (const [type, square] of [['pointerdown', [0, 5]], ['pointermove', [11, 5]], ['pointermove', [11, 6]], ['pointermove', [0, 6]], ['pointerup', [0, 6]]]) soon.send(type, square);
    slow = false; await answer(); await pause(400);
    check('... also when its check answers at the very moment that one is let go', waits && !sentTo.length && lettersOf(soon.now().source).filter(row => /[^.]/.test(row)).length === 1 && soon.one('[data-focus="use"]').getAttribute('aria-disabled') === 'true', { waits, sentTo });
    // Undone before anything new was built: it's the drawing that was being checked again.
    await soon.key('z', { metaKey: true }); await until(() => sentTo.length, 3000); await pause(300); sentTo.length = 0;
    await soon.key('b'); soon.one('[data-focus="tip:1"]').click(); await soon.color(RED);
    slow = true;
    await soon.stroke([[6, 6]]);
    await until(() => waiting.length, 2000);
    soon.send('pointerdown', [8, 8]); soon.send('pointerup', [8, 8]); soon.one('[data-focus="undo"]').click();
    slow = false; await answer(); await until(() => sentTo.length, 3000);
    check('a drawing that is there again after an Undo is shown, however late its check answers', sentTo.length === 1 && sentTo[0] === 'red', { sentTo });
    soon.close();

    // The very first stroke, and at once a finger that rests until it takes a color.
    const three = open({ source: emptySource('noLegs', 12, 12) }), finger = { id: 5, pointer: 'touch' };
    await three.click('[data-focus="tip:3"]');
    for (const [type, square] of [['pointerdown', [4, 5]], ['pointermove', [4, 7]], ['pointerup', [4, 7]]]) three.send(type, square);
    three.send('pointerdown', [5, 5], finger);
    const moves = await until(() => three.one('.ed-cover').hidden, 4000);
    three.send('pointerup', [5, 5], finger); await frame();
    check('the first stroke is shown, also when a finger rests on the grid right after it', moves && three.told.length === 1, { moves, told: three.told.length });
    three.close();
  },

  // A real mouse, and in Chrome real fingers: the browser makes the events, so this is also about what only it can do,
  // like holding a pointer that has left the grid.
  async held() {
    place.scrollIntoView();
    const body = paint(emptySource('noLegs', 16, 16), 'front', [4, 5, 6, 7, 8, 9].flatMap(r => [6, 7, 8, 9, 10, 11].map(c => [c, r])), BLUE);
    const me = open({ source: emptySource('noLegs', 16, 16) });
    await me.key('m'); await frame();
    const point = square => { const { clientX: x, clientY: y } = me.at(square); return { x, y }; };
    const { x, y } = point([14, 3]), { x: x2, y: y2 } = point([14, 9]), out = me.one('.ed-beside').getBoundingClientRect().left + 40;
    await hand('down', { x, y }); await hand('move', { x: out, y }); await hand('move', { x: out, y: y2 }); await hand('move', { x: x2, y: y2 }); await hand('up', { x: x2, y: y2 });
    check('held, the pointer is followed outside the grid: nothing is colored between where it left and where it came back', painted(me) === 4 && letters(me)[3] === '..............BB' && letters(me)[9] === '..............BB' && me.told.length === 1, { art: letters(me).map((row, r) => `${r}:${row}`).filter(row => row.includes('B')).join(' '), told: me.told.length });
    await hand('down', point([2, 12])); await hand('move', { x: out, y: point([2, 12]).y }); await hand('up', { x: out, y: point([2, 12]).y });
    check('and let go outside, the stroke is kept at once', me.told.length === 2 && letters(me)[12] === '..BBBBBBBBBBBBBB', { told: me.told.length, row: letters(me)[12] });
    await hand('down', point([2, 14])); await hand('move', point([4, 14])); await me.key('e');
    await hand('move', point([4, 5])); await hand('up', point([4, 5]));
    check('a key ends it, and the mouse that is still held draws nothing', me.told.length === 3 && letters(me)[14] === '..BBB...........' && letters(me)[5] === '................', { told: me.told.length });
    await me.key('b'); await hand('down', point([1, 0])); await hand('up', point([1, 0]));
    check('pressed again, it draws again', letters(me)[0] === '.B..............', { row: letters(me)[0] });
    // The window gets smaller while the mouse is held and stays where it is.
    const before = letters(me).map((row, r) => (r === 2 ? '.BB.............' : row)).join('/'), from = point([2, 2]);
    await hand('down', point([1, 2])); await hand('move', from);
    Object.assign(place.style, { width: '760px', height: '462px' }); await pause(120); await frame();
    await hand('up', from);
    check('let go in a window that got smaller meanwhile, the stroke is what was colored until then', letters(me).join('/') === before, { art: letters(me).join('/'), before });
    Object.assign(place.style, { width: '1040px', height: '782px' }); await pause(120); await frame();
    if (!mouse) {
      const touch = (type, ...at) => ({ type, fingers: at.map(({ x: left, y: top, which }) => [left, top, which]) }), fingers = async (type, ...at) => { await ask(touch(type, ...at)); await pause(30); await frame(); },
        finger = async (from, to) => { await ask([touch('Start', from), touch('Move', to)]); await pause(30); await frame(); }, rail = me.one('.ed-line').getBoundingClientRect(), beside = { x: rail.left + 4, y: rail.top };
      // What the browser says of the fingers, for the ones that fail.
      const heard = [], ends = new AbortController();
      for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'touchstart', 'touchcancel']) addEventListener(type, e => heard.push(`${type} ${e.pointerId ?? e.touches.length} ${e.target.dataset?.focus ?? e.target.classList?.[0] ?? e.target.nodeName}`), { capture: true, signal: ends.signal });
      let steps = me.told.length;
      await finger(point([1, 7]), point([5, 7])); await fingers('Start', point([5, 7]), beside); await fingers('Move', point([5, 1]), beside); await fingers('End');
      check('a second finger beside the grid ends the stroke of the first and keeps it', me.told.length === steps + 1 && letters(me)[7] === '.BBBBB..........' && letters(me)[1] === '................', { told: me.told.length - steps, row: letters(me)[7], heard: heard.splice(0) });
      steps = me.told.length;
      await finger(point([1, 5]), point([5, 5])); await fingers('Start', point([5, 5]), point([9, 1])); await fingers('Move', point([5, 1]), point([9, 5])); await fingers('End');
      check('one on the grid does the same, and draws nothing itself', me.told.length === steps + 1 && letters(me)[5] === '.BBBBB..........' && letters(me)[1] === '................', { told: me.told.length - steps, art: letters(me).slice(0, 6).join('/'), heard: heard.splice(0) });
      ends.abort();
      await finger(point([9, 1]), point([10, 1])); await fingers('End');
      check('and then a finger draws again', letters(me)[1] === '.........BB.....', { row: letters(me)[1] });
      me.close();
      // With a companion that moves beside the grid.
      const you = open({ source: body }), moves = await ready(you), middle = selector => { const b = you.one(selector).getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; }, spot = square => { const { clientX: left, clientY: top } = you.at(square); return { x: left, y: top }; };
      await you.key('m'); await you.color(BLUE);
      await finger(spot([1, 11]), spot([5, 11])); await fingers('Start', spot([5, 11]), middle('iframe')); await fingers('Move', spot([5, 1]), middle('iframe')); await fingers('End');
      check('one on the moving companion ends it too', moves && you.told.length === 1 && letters(you)[11] === '.BBBBB..........' && letters(you)[1] === '................', { moves, told: you.told.length, art: letters(you).join('/') });
      // It taps two tools, and the first one goes on after that.
      const pressed = name => you.one(`[data-focus="tool:${name}"]`).getAttribute('aria-pressed') === 'true';
      await finger(spot([1, 13]), spot([5, 13]));
      for (const name of ['mirror', 'eraser']) { const there = middle(`[data-focus="tool:${name}"]`); await fingers('Start', spot([5, 13]), there); await fingers('End', { ...there, which: 1 }); }
      await fingers('Move', spot([5, 1])); await fingers('End'); await pause(400);
      check('the tools it taps are pressed, once each, and the first finger colors nothing more', pressed('eraser') && pressed('mirror') && you.told.length === 2 && letters(you)[13] === '.BBBBB..........' && letters(you)[1] === '................', { eraser: pressed('eraser'), mirror: pressed('mirror'), told: you.told.length, art: letters(you).join('/') });
      you.close();
    }
    me.close();

    // A name is typed, and then a button pressed: the press takes the keyboard from the field, which is a step, and that
    // draws the buttons.
    const bo = open({ source: body, name: 'Bo' }), field = bo.one('.ed-name'), key = name => `[data-focus="${name}"]`;
    const press = selector => pressOn(bo.one(selector));
    const type = name => { field.focus(); field.value = name; field.dispatchEvent(new Event('input', { bubbles: true })); };
    await ready(bo);
    type('Nova'); await press(key('use')); await until(() => bo.done.length, 3000);
    check('a name typed, then one click on “Use it”: it is used, with that name', bo.done.length === 1 && bo.done[0].name === 'Nova', { done: bo.done.map(({ name }) => name) });
    type('Nora'); await press(key('tool:eraser'));
    check('the same with a tool', bo.one(key('tool:eraser')).getAttribute('aria-pressed') === 'true' && bo.now().name === 'Nora', { name: bo.now().name });
    type('Nele'); await press(key('undo'));
    check('with Undo, which takes the new name back', bo.now().name === 'Nora' && field.value === 'Nora', { name: bo.now().name });
    type('Nils'); await press(key('size'));
    const sized = bo.one(key('size')).getAttribute('aria-pressed'); await bo.key('b');
    type('Nele'); await press(key('view:side'));
    const side = bo.one(key('view:side')).getAttribute('aria-checked'); await bo.click(key('view:front'));
    type('Nils'); await press(key('known:eyes'));
    check('with the size, with Side, and with what is known of its eyes', sized === 'true' && side === 'true' && bo.one(key('known:eyes')).getAttribute('aria-expanded') === 'true', { sized, side, eyes: bo.one(key('known:eyes')).getAttribute('aria-expanded') });
    // The Tab key: the browser has chosen the next button before the field is left. (WebKit's here has no real keyboard.)
    type('Mia'); if (mouse) bo.one(key('undo')).focus(); else await ask({ key: 'Tab', code: 9 });
    await pause(60); await frame();
    check('and with the Tab key the next button has the keyboard', bo.on().dataset.focus === 'undo' && bo.now().name === 'Mia', { on: bo.on().dataset?.focus ?? bo.on().className, name: bo.now().name });
    // The preview is a page of its own, with nothing in it to click.
    const b = bo.one('iframe').getBoundingClientRect(), spot = { x: b.left + b.width / 2, y: b.top + b.height / 2 }, hit = document.elementFromPoint(spot.x, spot.y);
    bo.paper().focus(); await hand('down', spot); await hand('up', spot);
    check('a click on the preview leaves the keyboard in the editor, and what is over it belongs to this page', hit.tagName !== 'IFRAME' && bo.one('.companion-editor').contains(bo.on()) && bo.on().tagName !== 'IFRAME', { hit: hit.tagName, on: bo.on().tagName });
    bo.close();
  },

  // Every size, light and dark: nothing cut off, nothing over another thing, no scrollbar where there is to be none.
  async sizes() {
    const bad = [], least = matchMedia('(pointer: coarse)').matches ? 40 : 32;
    const phone = open({ size: [360, 640] });
    await phone.templates(); await frame();
    const choices = phone.all('.ed-sizes button');
    if (choices.length !== 4 || new Set(choices.map(el => el.offsetTop)).size !== 1) bad.push('360: the sizes of the empty grid');
    phone.close();
    // (The suggested side, in the narrowest and lowest of those where the preview stays on top: the whole grid fits below what stays.)
    const suggested = open({ size: [360, 640], source: lettersSource(FIGURE) });
    await suggested.click('[data-focus="view:side"]'); await frame();
    const grid = suggested.one('.ed-grid'), edges = el => el.getBoundingClientRect();
    if (!suggested.one('.ed-suggestion')) bad.push('360: no suggestion for the side');
    grid.scrollIntoView({ block: 'start' }); await frame();
    const covered = Math.max(...suggested.all('.ed-preview, .ed-top').filter(el => getComputedStyle(el).position === 'sticky').map(el => edges(el).bottom)), under = edges(suggested.one('.ed-body')).bottom;
    if (edges(grid).top < covered || edges(grid).bottom > under) bad.push(`360: the grid of the suggested side is ${edges(grid).top} to ${edges(grid).bottom}, and there is room from ${covered} to ${under}`);
    suggested.close();
    // (The letters of Windows and Linux are wider than a Mac's: the small windows with the widest of them, too.)
    const wide = new CSSStyleSheet(), SIZES = [[1040, 782], [1040, 686], [760, 462], [700, 520], [760, 380], [520, 760], [420, 760], [420, 640], [520, 639], [520, 391]], SMALL = SIZES.slice(2, 5);
    wide.replaceSync('* { font-family: Verdana, "DejaVu Sans", sans-serif !important; }');
    for (const [theme, dir, sizes, letters] of [['light', 'ltr', SIZES], ['dark', 'rtl', SIZES], ['light', 'ltr', SMALL, 'wide letters']]) for (const size of sizes) {
      document.adoptedStyleSheets = [...document.adoptedStyleSheets.filter(sheet => sheet !== wide), ...(letters ? [wide] : [])];
      wear(place, { theme, color: 'sky', density: 'comfortable' }); place.dir = dir;
      const others = () => ['Clay', 'W'.repeat(24), 'Bit', 'Tux', 'Nova'].map((name, i) => ({ name, colors: Array.from({ length: 2 + 3 * i }, (_, n) => `#${(0x102030 + (9 * i + n) * 0x0a0b0c).toString(16)}`) }));   // (more than fit)
      let me = open({ size, others, isOn: () => false }); const stacked = size[0] < 700, scrolls = stacked || size[1] < 456;
      try {
        const look = when => {
          const name = `${size.join('x')} ${letters ?? theme} ${when}`, box = place.getBoundingClientRect(), body = me.one('.ed-body');
          for (const el of [place.firstElementChild, ...me.all('*')]) {
            const { overflowY, overflowX } = getComputedStyle(el);
            // (one pixel wide: words only a screen reader has)
            if (overflowX !== 'visible' && el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 1 && !el.matches('.ed-colors, input, .ed-state, .ed-said, .ed-state-words, .ed-paper, .ed-film, .ed-hand-of b, .ed-known-head small')) bad.push(`${name}: ${el.className || `${el.localName} in ${el.parentElement?.className}`} is ${el.scrollWidth - el.clientWidth} px too wide`);
            if (['auto', 'scroll'].includes(overflowY) && el.scrollHeight > el.clientHeight + 1 && !(scrolls && (stacked ? el === body : el.matches('.ed-work, .ed-about'))) && !el.matches('.ed-colors, .ed-about, .ed-hand')) bad.push(`${name}: ${el.className} scrolls ${el.scrollHeight - el.clientHeight} px`);
          }
          for (const el of me.all('button, input, [role="slider"]')) {
            if (el.closest('.ed-about, .ed-hand')) el.scrollIntoView({ block: 'nearest' });   // (what is known of it, and the colors at hand, can be longer than their place, and scroll there)
            const b = el.getBoundingClientRect();
            if (!b.width || el.closest('.ed-colors')) continue;
            const what = el.dataset.focus || el.className || el.type;
            if (isBlank(el)) bad.push(`${name}: ${what} shows neither words nor a picture`);
            if (b.left < box.left - 0.5 || b.right > box.right + 0.5 || (!scrolls && (b.top < box.top || b.bottom > box.bottom + 0.5))) bad.push(`${name}: ${what} is outside`);
            const high = (el.closest('label, .seg') ?? el).getBoundingClientRect().height;   // (what takes the click, or the row it's in)
            if (Math.round(high) < (el.getAttribute('role') === 'slider' ? 24 : least)) bad.push(`${name}: ${what} is ${high} px high`);
            if (scrolls) el.scrollIntoView({ block: 'center' });
            const c = el.getBoundingClientRect(), there = document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2);
            if (!(el.closest('label') ?? el).contains(there) && !there?.contains(el)) bad.push(`${name}: ${what} is under ${there?.className}`);
          }
          const panel = me.one('.ed-about:not([hidden])'), hand = me.one('.ed-hand');
          if (hand && hand.clientHeight < 60) bad.push(`${name}: only ${hand.clientHeight} px are left for the colors at hand`);
          if (panel && panel.clientHeight < Math.min(size[1] < 456 ? 96 : 120, panel.scrollHeight)) bad.push(`${name}: only ${panel.clientHeight} px are left for what is known of it`);
          if (panel) panel.scrollTop = 0;
          const paper = me.paper()?.getBoundingClientRect(), room = me.one('.ed-grid')?.getBoundingClientRect(), sq = parseFloat(me.paper()?.style.getPropertyValue('--sq'));
          if (paper && (paper.left < room.left || paper.right > room.right || paper.top < room.top - 0.5 || paper.bottom > room.bottom + 0.5)) bad.push(`${name}: the grid is larger than its place`);
          if (paper && (sq < 6 || !Number.isInteger(Math.round(sq * devicePixelRatio * 1000) / 1000))) bad.push(`${name}: a square is ${sq} px`);
          if (paper && me.one('.ed-hover:not([hidden])') && dir === 'rtl' && Math.abs(me.one('.ed-hover').getBoundingClientRect().left - paper.left - 5 * sq) > 1) bad.push(`${name}: the grid is mirrored`);
          // Somewhere on the way down all of the grid shows, with nothing over it, whatever stays on top.
          if (paper) {
            if (scrolls) me.one('.ed-grid').scrollIntoView({ block: 'start' });
            const p = me.paper().getBoundingClientRect(), rows = Math.round(p.height / sq), covered = [0.5, rows / 2, rows - 0.5].filter(r => !me.one('.ed-place').contains(document.elementFromPoint(p.left + 3, p.top + r * sq)));
            if (covered.length) bad.push(`${name}: rows ${covered.map(Math.floor)} of the grid are covered`);
            body.scrollTop = 0; me.one('.ed-work').scrollTop = 0;
          }
        };
        const seen = (what, when) => { const b = me.one(what).getBoundingClientRect(), there = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); if (!me.one(what).contains(there)) bad.push(`${size.join('x')} ${theme}: ${what} isn't in sight ${when}`); };
        await frame(); look('at the start'); await me.templates(); await frame(); look('with the templates');
        await me.click('[data-focus="start:empty"]');
        await figure(me); await frame(); look('with a figure');
        for (const part of ['eyes', 'arms', 'legs']) { await me.click(`[data-focus="known:${part}"]`); look(`its ${part}`); }
        await me.click('[data-focus="known:arms"]'); await me.click('[data-focus="ready:arms:block"]'); look('arms that are added'); await me.click('[data-focus="both:arms"]'); look('one side alone'); await me.click('[data-focus="both:arms"]'); await me.key('z', { metaKey: true }); await me.key('b');
        await me.click('[data-focus="tool:select"]'); await me.stroke([[4, 10], [5, 12]]); await me.click('[data-focus="do:copy"]'); look('a selection'); await me.key('Escape'); look('something to paste');
        await me.click('[data-focus="tab:moves"]'); await until(() => me.one('[data-focus="moment:walk"] small').textContent); look('its animations');
        for (const as of ['walk', 'hop', 'travel', 'sleep', 'fight', 'attack', 'idle', 'dance', 'pointer', 'win', 'lose']) { await me.click(`[data-focus="moment:${as}"]`); await until(() => me.all('.ed-tile canvas').every(one => one.matches('.ed-drawn'))); look(`its animations: ${as}`); if (size[1] >= 520 || !stacked) { const head = me.one(`[data-focus="moment:${as}"]`); head.click(); head.click(); await frame(); seen(`[data-focus="moment:${as}"]`, 'when it opens'); } }
        me.one('.ed-body').scrollTop = 0; await me.click('[data-focus="tab:body"]');
        await me.click('[data-focus="tool:size"]'); look('its size');
        for (let i = 0; i < 5; i++) await me.click('[data-edge="top"][data-way="less"]');
        look('asking'); await me.click('[data-focus="answer:no"]');
        await me.click('.ed-plus'); await frame(); seen('[data-focus="chooser:done"]', 'when it opens'); seen('.ed-shades', 'when it opens'); look('a color'); await me.click('[data-focus="chooser:done"]'); await frame(); seen('.ed-paper', 'after the chooser');
        await me.click('[data-focus="view:side"]'); look('its side');
        await me.click('[data-focus="side:drawn"]'); await me.click('[data-focus="side:front"]'); if (!stacked) seen('[data-focus="side:keep"]', 'when it asks'); look('its side goes');
        me.close(); me = open({ size, source: emptySource('floats', 48, 48) }); await frame(); look('48 squares');
      } catch (e) { bad.push(`${size.join('x')} ${theme}: ${e.message}`); }
      me.close();
    }
    wear(place, { theme: 'light', color: 'sky', density: 'comfortable' }); place.dir = 'ltr';
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter(sheet => sheet !== wide);
    check('in every size nothing is cut off or covered, and only narrow pages scroll', !bad.length, { bad: [...new Set(bad)].slice(0, 20) });
  },

  // How long the work for one frame takes on the largest grid. (From the event to the finished layout.)
  async speed() {
    let source = emptySource('noLegs', 48, 48);
    const colors = Array.from({ length: 40 }, (_, i) => `#${(0x102030 + i * 0x050403).toString(16)}`);
    colors.forEach((color, i) => { source = paint(source, 'front', Array.from({ length: 48 }, (_, c) => [c, i + 4]), color); });
    const me = open({ source }), times = [], layout = () => me.one('.companion-editor, .ed-paper').getBoundingClientRect().width;
    await ready(me);
    const timed = does => { const from = performance.now(); does(); layout(); return performance.now() - from; };
    await me.click('[data-focus="tip:3"]').catch(() => me.all('.ed-tips button')[2].click());
    await frame();
    for (let n = 0; n < 4; n++) {
      times.push(timed(() => me.send('pointerdown', [2, 2 + n * 8])));
      for (let i = 0; i < 40; i++) { times.push(timed(() => { for (let k = 0; k < 4; k++) me.send('pointermove', [2 + (i * 7 + k * 5) % 44, 2 + n * 8 + (i + k) % 9]); })); await frame(); }
      times.push(timed(() => me.send('pointerup', [20, 20])));
      await pause(60);
    }
    times.sort((a, b) => a - b);
    const sum = times.reduce((a, b) => a + b, 0) / times.length, slow = times[Math.floor(times.length * 0.95)];
    const most = new URLSearchParams(location.search).has('slow') ? 30 : 8;
    check('drawing on 48 x 48 squares takes at most 8 ms of a frame', slow <= most, { ms: `${sum.toFixed(2)} on average, ${slow.toFixed(1)} the slowest 5 %, ${times.at(-1).toFixed(1)} the longest` });
    // A color that is changed: every square with it, live.
    await me.click(`[data-color="${colors[20]}"]`); if (!me.one('.ed-chooser')) await me.click('.ed-color.on');
    const field = me.one('.ed-code'), changes = [];
    for (let i = 0; i < 40; i++) { field.value = `#${(0x809010 + i * 0x010204).toString(16)}`; changes.push(timed(() => field.dispatchEvent(new Event('input', { bubbles: true })))); await frame(); }
    changes.sort((a, b) => a - b);
    check('so does changing a color on it', changes[37] <= most, { ms: `${(changes.reduce((a, b) => a + b, 0) / 40).toFixed(2)} on average, ${changes[37].toFixed(1)} the slowest 5 %, ${changes[39].toFixed(1)} the longest` });
    me.close();
  },

  // Another editor on the same screen: nothing in it needs a companion.
  async other() {
    const me = open({ create: createOther }), rows = () => me.now().colors.map(color => ({ [RED]: 'R', [BLUE]: 'B', [GREEN]: 'G' })[color] ?? (color ? '?' : '.')).join(''), on = () => me.one('.ed-tool[aria-pressed="true"]')?.dataset.focus, undo = () => me.key('z', { metaKey: true });
    check('it has its tools, its colors and its name', me.all('.ed-rail button').map(el => el.dataset.name).join() === 'part,pencil,eraser,fill,picker,mirror' && on() === 'tool:part' && me.one('.ed-name').value === 'Bo' && [RED, BLUE, GREEN].every(color => me.all('.ed-colors [data-color]').filter(el => el.dataset.color === color).length === 1) && me.one('.ed-color.on').dataset.color === GREEN,
      { rail: me.all('.ed-rail button').map(el => el.dataset.name).join(), on: on(), name: me.one('.ed-name').value, colors: me.all('.ed-colors [data-color]').map(el => el.dataset.color).slice(0, 4).join(), color: me.one('.ed-color.on')?.dataset.color });
    await me.stroke([[0, 0]]);
    check('its own tool is a step, shown at once, and what is shown beside it follows', rows() === 'G..GBB..' && seen(me, [3, 0]) === rgb(GREEN) && me.told.length === 1 && await until(() => me.one('.ed-cover').textContent === 'shown: 4'), { rows: rows(), told: me.told.length, cover: me.one('.ed-cover').textContent });
    await me.key('b'); await me.color(BLUE);
    me.send('pointerdown', [1, 0]); me.send('pointermove', [2, 0]);
    const during = [seen(me, [2, 0]), me.told.length];
    me.send('pointerup', [2, 0]); await frame();
    check('a key takes the pencil, and a stroke is one step', on() === 'tool:pencil' && during.join() === `${rgb(BLUE)},1` && rows() === 'GBBGBB..' && me.told.length === 2 && me.one('.ed-tips'), { on: on(), during, rows: rows() });
    me.send('pointerdown', [2, 1]); me.send('pointermove', [3, 1]); await me.key('Escape'); me.send('pointerup', [3, 1]); await frame();
    check('Escape takes a stroke back', rows() === 'GBBGBB..' && me.told.length === 2, { rows: rows() });
    await me.click('.ed-color.on');
    const code = me.one('.ed-code'), type = hex => { code.value = hex; code.dispatchEvent(new Event('input', { bubbles: true })); };
    type(RED); await frame();
    const mixing = [seen(me, [1, 0]), me.told.length];
    type(DARK); await me.click('[data-focus="chooser:done"]');
    check('a color is mixed in one step, and seen meanwhile', mixing.join() === `${rgb(RED)},2` && rows() === 'G??G??..' && me.told.length === 3 && !me.one('.ed-chooser'), { mixing, rows: rows(), told: me.told.length });
    await undo(); await undo();
    const undone = rows(); await me.click('[data-focus="redo"]');
    check('Undo and Redo, with the keys and the buttons', undone === 'G..GBB..' && rows() === 'GBBGBB..', { undone, rows: rows() });
    const field = me.one('.ed-name'); field.focus(); field.value = 'Bea'; field.dispatchEvent(new Event('input', { bubbles: true })); await me.key('Enter');
    check('a name is a step, and the draft is kept', me.now().name === 'Bea' && me.on() === me.paper() && await until(() => me.one('.ed-state').textContent === 'Draft kept'), { name: me.now().name, said: me.one('.ed-state').textContent });
    await me.click('[data-focus="use"]');
    check('“Use it” hands over what was there', await until(() => me.done.length) && me.done[0].about === me.now(), { done: me.done.length });
    await me.key('e'); for (const r of [0, 1]) await me.stroke([[0, r], [3, r]]);
    check('and says why when it can’t', rows() === '........' && me.one('[data-focus="use"]').title === 'Nothing is colored.', { rows: rows(), title: me.one('[data-focus="use"]').title });
    me.close();
    check('closed, nothing is left', !place.childElementCount);
  },

  // The grid by itself: any drawing, frames on its parts, and which square was tapped.
  async grid() {
    const box = document.createElement('div'), told = [], on = Object.fromEntries(['down', 'move', 'up', 'tap', 'pick', 'locked'].map(name => [name, square => told.push([name, String(square)].join(' '))]));
    Object.assign(box.style, { position: 'relative', width: '300px', height: '300px' });
    box.className = 'companion-editor'; place.append(box);
    const grid = createGrid(box, { label: 'A drawing', on });
    Object.assign(box.querySelector('.ed-place').style, { position: 'absolute', inset: '0' });
    for (const el of box.querySelectorAll('.ed-paper')) el.style.position = 'absolute';
    grid.show({ key: 'hat', art: ['AA..', 'AB..', '....', '....'], colors: { A: '#ff0000', B: '#00ff00' }, fixed: true, tools: true });
    await frame();
    grid.tapping(true);
    const paper = box.querySelector('.ed-paper'), b = paper.getBoundingClientRect(), fire = (type, x, y) => paper.dispatchEvent(new PointerEvent(type, { clientX: b.left + x, clientY: b.top + y, pointerId: 1, pointerType: 'mouse', buttons: 1, bubbles: true, cancelable: true }));
    const sq = parseFloat(paper.style.getPropertyValue('--sq'));
    fire('pointerdown', sq * 2.5, sq * 1.5); fire('pointerup', sq * 2.5, sq * 1.5);
    check('while it is tapped on it tells the square and draws nothing', told.join() === 'tap 2,1', { told: told.join() });
    grid.tapping(false);
    fire('pointerdown', sq * 2.5, sq * 1.5); fire('pointerup', sq * 2.5, sq * 1.5);
    check('after that it draws again', told.some(s => s.startsWith('down')) && told.some(s => s.startsWith('up')), { told: told.join() });
    // On the smallest squares: those beside the hat's line and beside a frame that is taken are colored, not the marks moved.
    grid.show({ key: 'large', art: Array(48).fill('A'.repeat(48)), colors: { A: '#ff0000' }, fixed: true, tools: true });
    await frame();
    const small = parseFloat(paper.style.getPropertyValue('--sq')), box48 = paper.getBoundingClientRect(), grips = [];
    on.down = (at, grip) => grips.push(grip?.id ?? 'colors');
    const at = (c, r) => { for (const type of ['pointerdown', 'pointerup']) paper.dispatchEvent(new PointerEvent(type, { clientX: box48.left + c * small, clientY: box48.top + r * small, pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, isPrimary: true, bubbles: true, cancelable: true })); };
    grid.marks([{ id: 'head', how: 'head', box: [10, 20, 30, 20], sizes: [true, false] }]);
    at(20.5, 19.5); at(20.5, 20.5); at(20.5, 20);
    grid.marks([{ id: 'eyes:0', how: 'painted', box: [10, 20, 12, 22], sizes: [true, true] }], 'eyes:0');
    at(9.5, 21.5); at(11.5, 23.5); at(11.5, 21.5);
    check('squares beside the hat’s line and beside a frame are colored, however small they are', small <= 7 && grips.join() === 'colors,colors,head,colors,colors,eyes:0', { small, grips: grips.join() });
    // Which square the pointer is over: told once for each, and once more when it's gone.
    const over = [], passes = (type, c, r, more) => paper.dispatchEvent(new PointerEvent(type, { clientX: box48.left + c * small, clientY: box48.top + r * small, pointerId: 1, pointerType: 'mouse', bubbles: type !== 'pointerleave', ...more }));
    grid.marks([]); on.over = square => over.push(String(square));
    for (const c of [3.2, 3.8, 4.1, 4.2]) passes('pointermove', c, 5.5);
    grid.show({ key: 'large', art: Array(48).fill('A'.repeat(48)), colors: { A: '#0000ff' }, fixed: true, tools: true }); grid.pen({ tip: 2 });
    passes('pointermove', 4.4, 6.5); passes('pointerleave', 4.4, 60); passes('pointerleave', 4.4, 60); passes('pointermove', 9.5, 9.5, { pointerType: 'touch' });
    check('the square the pointer is over is told once, however often it moves or the grid is drawn, and once that it left', over.join(' ') === '3,5 4,5 4,6 null', { over: over.join(' ') });
    grid.destroy(); box.remove();
  },

  // In a ShadowRoot, and nothing left of it.
  async close() {
    const me = open(); me.close(); await pause(500);
    const count = () => ({ timers: running.timers.size, listeners: running.listeners, sizes: running.sizes, workers: running.workers.size, elements: document.querySelectorAll('*').length, sheets: document.adoptedStyleSheets.length }), before = count();
    for (let i = 0; i < 10; i++) {
      const again = open({ source: i % 2 ? emptySource('legs', 16, 16) : null });
      if (i % 2) { await again.stroke([[2, 2], [9, 9]]); again.send('pointerdown', [3, 3], { pointer: i % 4 === 1 ? 'touch' : 'mouse' }); if (i % 3) await pause(120); if (i % 4 === 3) { await again.click('[data-focus="tab:moves"]'); await again.click('[data-focus="moment:sleep"]'); await pause(150); } }
      again.close();
    }
    // Closed by whoever is told something, and opened again there and then with what was told.
    const inside = async act => {
      let next = null, one = null, closes = false, outs = 0;
      const again = (from, more) => open({ source: from, ...more }), shut = from => { if (!closes) return; closes = false; one.close(); next = again(from); };
      one = open({ source: emptySource('noLegs', 12, 12), host: from => shut(from), onBack: () => { outs++; } });
      await one.key('m'); await one.color(BLUE);
      await one.stroke([[1, 1], [3, 1]]);
      one.send('pointerdown', [1, 3]); one.send('pointermove', [4, 3]);
      closes = true;
      await act(one); await frame(); await pause(60);
      const last = one.told.at(-1).source, got = { told: one.told.length, last: lettersOf(last).slice(0, 4).join('/'), now: one.editor.now().source === last, next: next && lettersOf(next.now().source).slice(0, 4).join('/'), outs, done: one.done.length, editors: place.childElementCount };
      next?.close(); one.close();
      return got;
    };
    const both = '............/.BBB......../............/.BBBB.......', acts = { undo: one => one.key('z', { metaKey: true }), 'the eraser': one => one.key('e'), Back: one => one.one('[data-focus="back"]').click(), 'Use it': one => one.one('[data-focus="use"]').click(), 'the end itself': one => one.close() }, wrong = [];
    for (const [called, act] of Object.entries(acts)) { const got = await inside(act); if (got.told !== 2 || got.last !== both || !got.now || got.next !== both || got.outs || got.done || got.editors !== 1) wrong.push({ called, ...got }); }
    check('closed while the host is told of a stroke, that stroke is the last it hears of', !wrong.length, { wrong });
    // ... whatever it was that made the step, and nothing in the page fails for it.
    const failed = [], hears = e => { failed.push(String(e.error?.stack ?? e.message).slice(0, 160)); e.preventDefault(); }, ends = [];
    addEventListener('error', hears);
    const types = one => { const field = one.one('.ed-name'); field.focus(); field.value = 'Bo'; field.dispatchEvent(new Event('input', { bubbles: true })); return field; };
    const mixes = async one => { await one.click('.ed-colors .ed-color.on'); const code = one.one('.ed-code'); code.value = RED; code.dispatchEvent(new Event('input', { bubbles: true })); };
    for (const [called, act] of Object.entries({
      'Done in the chooser': async one => { await mixes(one); await one.click('[data-focus="chooser:done"]'); },
      'another color in the chooser': async one => { await mixes(one); await one.click('.ed-chooser [data-color]'); await one.click('[data-focus="chooser:done"]'); },
      'a press on the grid while a name is typed'(one) { types(one); one.send('pointerdown', [5, 5]); },
      'a finger on the grid while a name is typed': async one => { types(one); one.send('pointerdown', [5, 5], { pointer: 'touch' }); await pause(600); },
      'Enter in the name': one => types(one).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })),
      'an animation': async one => { await one.click('[data-focus="tab:moves"]'); await one.click('[data-focus="moment:sleep"]'); await until(() => one.all('.ed-tile').length > 1); await one.click(one.all('.ed-tile').find(tile => tile.getAttribute('aria-pressed') !== 'true')); },
    })) {
      let closes = false;
      const one = open({ source: lettersSource(FIGURE), host() { if (closes) one.close(); } });
      closes = true;
      const had = failed.length;
      try { await act(one); } catch (error) { failed.push(String(error)); }
      await frame(); await pause(60);
      if (failed.length > had || one.told.length !== 1 || place.childElementCount) ends.push({ called, told: one.told.length, failed: failed.slice(had), left: place.childElementCount });
      one.close();
    }
    removeEventListener('error', hears);
    check('closed while it’s told of any other step, nothing fails in the page and nothing is left', !ends.length, { ends });
    let used = 0;
    const user = open({ source: paint(emptySource('noLegs', 12, 12), 'front', [4, 5, 6, 7].flatMap(r => [4, 5, 6, 7].map(c => [c, r])), BLUE), onDone() { used++; user.close(); user.close(); } });
    await ready(user); await user.click('[data-focus="use"]'); await until(() => used, 2000); await pause(100);
    check('closed when “Use it” hands over the design, nothing follows', used === 1 && !user.told.length && !place.childElementCount, { used, told: user.told.length });

    await pause(800);
    const after = count();
    check('opened and closed ten times, nothing is left', JSON.stringify(before) === JSON.stringify(after) && !place.childElementCount, { before: JSON.stringify(before), after: JSON.stringify(after) });
    const host = document.createElement('div'); Object.assign(host.style, { height: '700px' }); place.append(host);
    const shadow = host.attachShadow({ mode: 'open' }), sheets = document.adoptedStyleSheets.length, editor = createEditor(shadow, { source: emptySource('legs', 16, 16), check: checkDesign });
    await frame();
    const rail = shadow.querySelector('.ed-rail').getBoundingClientRect(), paper = shadow.querySelector('.ed-paper').getBoundingClientRect();
    check('in a ShadowRoot it looks the same and leaves the page alone', rail.height > 200 && paper.width > 200 && document.adoptedStyleSheets.length === sheets && shadow.activeElement === shadow.querySelector('.ed-paper'), { rail: rail.height, paper: paper.width });
    editor.destroy();
    check('and it leaves nothing there', !shadow.childElementCount && !shadow.adoptedStyleSheets.length);
    host.remove();
  },
};

// In a row read from right to left, Left goes on and Right comes back.
async function arrows(me, selector) {
  const row = me.one(selector), [first, second] = row.querySelectorAll('button'), was = me.on();
  for (const dir of ['ltr', 'rtl']) {
    row.dir = dir;
    first.focus();
    const right = dir === 'ltr', x = () => me.on().getBoundingClientRect().left, from = x();
    await me.key(right ? 'ArrowRight' : 'ArrowLeft');
    const to = x(), there = me.on() === second;
    await me.key(right ? 'ArrowLeft' : 'ArrowRight');
    check(`${selector} (${dir}): the arrows go the way they point`, there && (right ? to > from : to < from) && me.on() === first, { from, to });
  }
  row.removeAttribute('dir');
  was?.focus();
}

// figure(): someone with two legs, two eyes and arms, that somebody drew. ready(me): the preview of the companion's editor moves.
const kit = { at, open, check, until, frame, pause, place, seen, rgb, ready, arrows, along, mouse, ask, hand, pressOn, figure: () => lettersSource(FIGURE, { legs: { how: 'painted', boxes: [[4, 10, 5, 12], [10, 10, 11, 12]] } }) };
export default async function all() {
  const telling = setInterval(tellWhere, 3000), parts = new URLSearchParams(location.search).getAll('part'), media = window.matchMedia.bind(window);
  // (A computer can be set to less motion, as GitHub's Macs are. What stands still then has a check of its own.)
  window.matchMedia = query => (/reduced-motion/.test(query) ? { matches: false, addEventListener() {}, removeEventListener() {} } : media(query));
  for (const [name, part] of Object.entries({ ...PARTS, ...skinParts(kit), ...hatParts(kit), ...playParts(kit), ...ownParts(kit) })) {
    if (parts.length && !parts.includes(name)) continue;
    at(name);
    try { await part(); } catch (e) { check(`${name}: it stopped`, false, { error: String(e?.stack ?? e).slice(0, 600) }); for (const one of still) one.close(); place.replaceChildren(); }   // (left open, its styles would change what comes after)
  }
  clearInterval(telling);
  return JSON.stringify(results);
}
