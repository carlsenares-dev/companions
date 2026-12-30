// The side of a companion of one's own, as long as nobody has colored it: a suggestion, made from the front. The first thing that changes
// a square there makes it one's own, just as it is shown, together with that change and in one step; nothing else does. Told from what somebody
// does with the mouse and the keys, what they see on the grid then, and what the host hears. How it's built stands nowhere in here.
//   node --test tools/editor-side-outside.test.mjs                       SIDE_RUNS=300 SIDE_SEED=0: so many companions by chance, from this one on
import { on, openPage, press, send } from './lib/pretend-page.mjs';   // (first: it sets up a page without a browser)
import { pixelCanvases } from './lib/pixel-canvas.mjs';
import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { isDeepStrictEqual as alike } from 'node:util';

// ---------- a page on which an editor can be opened ----------
class Watcher { observe() {} unobserve() {} disconnect() {} }
const PLACE = { width: 400, height: 300 };                    // (where the grid is laid out: it asks for the room it has)
class SizeWatcher extends Watcher {
  constructor(does) { super(); this.does = does; }
  observe(target) { setTimeout(() => this.does?.([{ target, contentRect: { left: 0, top: 0, ...PLACE } }], this)); }
  disconnect() { this.does = null; }
}
const { prototype } = document.createElement('div').constructor, { querySelectorAll, getBoundingClientRect } = prototype;
Object.defineProperties(prototype, Object.getOwnPropertyDescriptors({ clientWidth: PLACE.width, clientHeight: PLACE.height, offsetWidth: PLACE.width, offsetHeight: PLACE.height,
  get disabled() { return this.hasAttribute('disabled'); }, set disabled(is) { if (is) this.setAttribute('disabled', ''); else this.removeAttribute('disabled'); },
  querySelectorAll(selector) { return selector === '*' ? [...this.inside()] : querySelectorAll.call(this, selector); },
  getBoundingClientRect() {
    const [left, top, width, height] = ['left', 'top', 'width', 'height'].map(side => parseFloat(this.style[side]));
    return width ? { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top } : getBoundingClientRect.call(this);
  } }));
Object.assign(globalThis, { IntersectionObserver: Watcher, ResizeObserver: SizeWatcher, location: { origin: 'https://app.test' },
  getComputedStyle: () => ({ direction: 'ltr', colorScheme: 'light', getPropertyValue: () => '' }),
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {} });

pixelCanvases();
const { createEditor } = await import('../maker/editor/editor.js'), { checkDesign } = await import('../maker/stage-check.js'), { emptySource } = await import('../maker/source.js');
const { STRINGS } = await import('../ui/strings.js'), { allNamed, anySource, anyWalker, drawing, marked } = await import('./lib/drawn-sources.mjs'), { everybody } = await import('./lib/strokes.mjs');
const { randomFrom, seedOf } = await import('../preview/gallery/random.js');

// The clock goes only when somebody waits, and then at once.
mock.timers.enable({ apis: ['setTimeout'] });
const turn = () => new Promise(done => setImmediate(done));
async function pause(ms = 20) { for (let gone = 0; gone < ms; gone += 10) { await turn(); mock.timers.tick(10); } await turn(); }
async function until(done, what, most = 8000) { for (let gone = 0; gone < most; gone += 10) { if (done()) return; await turn(); mock.timers.tick(10); } throw new Error(what); }
const words = name => STRINGS[`editor.${name}`], json = value => JSON.parse(JSON.stringify(value));
const RED = '#e5484d', GREEN = '#2f9e5b', VIOLET = '#8a5cd6';     // (in the row of colors, and no companion here has one of them)

// ---------- companions to begin with ----------
const ROWS = ['..BBBBBB..', '.BBBBBBBB.', '.BKBBBBKB.', '.BBBBBBBB.', '.BBBBBBBB.', '..BBBBBB..', '..DD..DD..', '..DD..DD..'];
const walker = (more = {}) => allNamed(drawing(ROWS, { kind: 'legs', eyes: marked([2, 2, 2, 2], [7, 2, 7, 2]), legs: marked([2, 6, 3, 7], [6, 6, 7, 7]), ...more }));

// What a source says, without a letter in it: which one a new color gets may change.
const PARTS = ['eyes', 'legs', 'arms', 'hanging', 'mouth', 'head'];
const colorsOf = ({ colors }, art) => art.map(row => [...row].map(ch => (ch === '.' ? '.' : colors[ch]?.toLowerCase() ?? '?')).join(' '));
// (A part that is found by itself is looked for again with every step: that's nobody's change.)
const viewOf = (source, view) => { const one = source[view], own = Object.fromEntries(Object.entries(one ?? {}).filter(([, part]) => part?.how !== 'auto')); return one?.art ? { ...json(own), art: colorsOf(source, one.art) } : json(one ?? null); };
const restOf = ({ front, side, colors, names, ...rest }) => json(rest);

// ---------- a person with the editor ----------
// Where the first column and the first row are that something is on.
const beginOf = rows => { const on = rows.flatMap((row, r) => row.flatMap((color, c) => (color === '.' ? [] : [[c, r]]))); return on.length ? [0, 1].map(i => Math.min(...on.map(at => at[i]))) : [0, 0]; };
// Squares are counted from where the companion's picture begins, both the ones that are pressed and what is seen: the paper may have more room
// around it. isAll: from the paper's own corner, with all that is on it.
async function open(t, source, { view = 'side', isAll = false } = {}) {
  const page = openPage(), place = page.body, told = [];
  const editor = createEditor(place, { source, name: 'Pebble', check: checkDesign, onBack() {}, onDone: async () => {}, onChange: async next => { told.push(next); return true; } });
  let gone = false, begins = [0, 0];
  const close = () => { if (!gone) { gone = true; editor.destroy(); } };
  t.after(close);
  const isSeen = el => { for (let up = el; up?.nodeType === 1; up = up.parentNode) if (up.hidden || up.style.display === 'none') return false; return true; };
  const find = key => place.querySelectorAll(`[data-focus="${key}"]`).find(isSeen) ?? null;
  const me = {
    editor, told, close, find, keys: () => place.querySelectorAll('[data-focus]').filter(isSeen).map(el => el.dataset.focus),
    off: key => !find(key) || find(key).disabled === true || find(key).getAttribute('aria-disabled') === 'true',
    press(el, what) {
      if (!el) throw new Error(`There is no ${what} among: ${me.keys().join(' ')}`);
      send(el, 'pointerdown', { pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1 }); el.focus(); send(el, 'pointerup', { pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 0 });
      el.click();
    },
    click(key) { me.press(find(key), key); },
    // A button by what stands on it, or by what a screen reader says.
    named: text => place.querySelectorAll('button').filter(isSeen).find(el => [el.textContent.trim(), el.getAttribute('aria-label'), el.getAttribute('title'), el.title].includes(text)) ?? null,
    clickOn(text) { me.press(me.named(text), `“${text}”`); },
    says: () => { const out = []; (function read(el) { if (!isSeen(el) || el.tag === 'style') return; for (const one of el.childNodes) if (one.nodeType === 3) out.push(one.textContent); else read(one); })(place); return out.join('\n'); },
    size: () => find('grid').getAttribute('aria-label').match(/\d+/g).slice(-2).map(Number),
    pointer(kind, [c, r], more = {}) {
      const grid = find('grid'), box = grid.getBoundingClientRect(), sq = parseFloat(grid.style['--sq']);
      return send(grid, `pointer${kind}`, { pointerId: 1, pointerType: 'mouse', isPrimary: true, button: kind === 'move' ? -1 : 0, buttons: kind === 'up' ? 0 : 1, clientX: box.left + (begins[0] + c + 0.5) * sq, clientY: box.top + (begins[1] + r + 0.5) * sq, ...more });
    },
    color(hex) { const { colors } = editor.now().source, letter = Object.keys(colors).find(ch => colors[ch].toLowerCase() === hex && find(`color:${ch}`)); me.click(find(`color:${hex}`) || !letter ? `color:${hex}` : `color:${letter}`); },
    down(squares, more) { me.pointer('down', squares[0], more); for (const one of squares.slice(1)) me.pointer('move', one, more); },
    stroke(squares, more) { me.down(squares, more); me.pointer('up', squares.at(-1), more); },
    key(key, more = {}) { find('grid').focus(); return press(on(), key, more); },
    // The frame that is dragged from one square to another.
    select([c0, r0, c1, r1]) { me.click('tool:select'); me.stroke([[c0, r0], [c1, r1]]); },
    // What is on the grid, square by square: its color, or "." where nothing is.
    // whole: all of the paper, from its own corner.
    async sees(whole = false) {
      await pause();
      const [left, top] = whole ? [0, 0] : begins;
      const [w, h] = me.size(), canvas = find('grid').querySelector('.ed-squares'), { width, height } = canvas, { data } = canvas.getContext('2d').getImageData(0, 0, width, height);
      return Array.from({ length: h - top }, (_, r) => Array.from({ length: w - left }, (_, c) => {
        const k = (Math.floor((top + r + 0.5) * height / h) * width + Math.floor((left + c + 0.5) * width / w)) * 4;
        return data[k + 3] < 200 ? '.' : `#${[0, 1, 2].map(i => data[k + i].toString(16).padStart(2, '0')).join('')}`;
      }));
    },
    // What was done has become a step: the host hears of it.
    async heard(n, what) { await until(() => told.length > n, `the host is never told: ${what}`); await pause(); return told.at(-1); },
    isSuggestion: () => place.querySelector('.companion-editor').classList.contains('ed-made'),
    now: () => editor.now().source,
  };
  await until(() => find('grid')?.style['--sq'], 'the grid is never laid out');
  // (Its side lies on the same paper as its front, and may be narrower.)
  if (!isAll) { const paper = beginOf(await me.sees()), picture = beginOf(source.front.art.map(row => [...row])); begins = [0, 1].map(i => paper[i] - picture[i]); }
  if (view === 'side') { me.click('view:side'); await pause(); }
  return me;
}
const said = seen => seen.map(row => row.map(color => (color === '.' ? '.'.repeat(7) : color)).join(' ')).join('\n');
// What is colored, counted from where the picture begins.
const onIt = seen => { const [c0, r0] = beginOf(seen); return seen.flatMap((row, r) => row.flatMap((color, c) => (color === '.' ? [] : [`${c - c0},${r - r0} ${color}`]))); };
const isOn = (seen, [c, r]) => (seen[r]?.[c] ?? '.') !== '.';
const differ = (one, other) => one.flatMap((row, r) => row.map((color, c) => [c, r]).filter(([c]) => other[r]?.[c] !== one[r][c]));
const put = (seen, cells) => { const next = seen.map(row => [...row]); for (const [c, r, color] of cells) if (next[r]?.[c] !== undefined) next[r][c] = color; return next; };
const inBox = ([c0, r0, c1, r1]) => Array.from({ length: (r1 - r0 + 1) * (c1 - c0 + 1) }, (_, i) => [c0 + i % (c1 - c0 + 1), r0 + Math.floor(i / (c1 - c0 + 1))]);
const cellsIn = (seen, box) => inBox(box).filter(at => isOn(seen, at)).map(([c, r]) => [c, r, seen[r][c]]);
const without = (seen, box) => put(seen, inBox(box).map(at => [...at, '.']));
const moved = (seen, box, [dc, dr]) => put(without(seen, box), cellsIn(seen, box).map(([c, r, color]) => [c + dc, r + dr, color]));
const turned = (seen, [c0, r0, c1, r1], way) => put(without(seen, [c0, r0, c1, r1]), cellsIn(seen, [c0, r0, c1, r1]).map(([c, r, color]) => (way === 'across' ? [c0 + c1 - c, r, color] : [c, r0 + r1 - r, color])));
// One area of one color, square beside square.
function areaAt(seen, [c0, r0]) {
  const color = seen[r0][c0], found = new Map(), next = [[c0, r0]];
  while (next.length) { const [c, r] = next.pop(); if (found.has(`${c},${r}`) || seen[r]?.[c] !== color) continue; found.set(`${c},${r}`, [c, r]); next.push([c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]); }
  return [...found.values()];
}

// ---------- everything that changes a square ----------
// does(me): what a person does. after(seen): what is on the grid then, from what was there.
const BOX = [1, 0, 3, 2], CMD = { metaKey: true };              // (a corner of it: turned over it isn't the same, with a face or without)
const CHANGES = {
  'the pencil, over a square that is colored': { does(me) { me.color(RED); me.stroke([[4, 3]]); }, after: seen => put(seen, [[4, 3, RED]]) },
  'the pencil, beside it': { does(me) { me.color(RED); me.stroke([[0, 0], [1, 0], [1, 1]]); }, after: seen => put(seen, [[0, 0, RED], [1, 0, RED], [1, 1, RED]]) },
  'the pencil with the keys': { does(me) { me.color(RED); me.key('ArrowRight'); me.key(' '); }, after: null },
  'the eraser': { does(me) { me.click('tool:eraser'); me.stroke([[4, 3], [5, 3]]); }, after: seen => put(seen, [[4, 3, '.'], [5, 3, '.']]) },
  'the eraser for a whole area': { does(me) { me.click('tool:eraser'); me.click('tip:area'); me.stroke([[3, 6]]); }, after: null },
  fill: { does(me) { me.click('tool:fill'); me.color(GREEN); me.stroke([[4, 3]]); }, after: seen => put(seen, areaAt(seen, [4, 3]).map(at => [...at, GREEN])) },
  'a selection moved with the mouse': { does(me) { me.select(BOX); me.stroke([[2, 1], [2, 2], [1, 2]]); me.key('Enter'); }, after: seen => moved(seen, BOX, [-1, 1]) },
  'a selection moved with the arrow keys': { does(me) { me.select(BOX); me.key('ArrowDown'); me.key('ArrowDown'); me.key('Enter'); }, after: seen => moved(seen, BOX, [0, 2]) },
  'a copy that Alt leaves': { does(me) { me.select(BOX); me.stroke([[2, 1], [1, 2], [1, 3]], { altKey: true }); me.key('Enter'); }, after: seen => put(seen, cellsIn(seen, BOX).map(([c, r, color]) => [c - 1, r + 2, color])) },
  'a selection turned over across': { does(me) { me.select(BOX); me.clickOn(words('flipAcross')); me.key('Enter'); }, after: seen => turned(seen, BOX, 'across') },
  'a selection turned over from top to bottom': { does(me) { me.select(BOX); me.clickOn(words('flipOver')); me.key('Enter'); }, after: seen => turned(seen, BOX, 'down') },
  'Empty it': { does(me) { me.select(BOX); me.clickOn(words('empty')); me.key('Enter'); }, after: seen => without(seen, BOX) },
  'the key Delete': { does(me) { me.select(BOX); me.key('Delete'); me.key('Enter'); }, after: seen => without(seen, BOX) },
  'cut out': { does(me) { me.select(BOX); me.key('x', CMD); me.key('Enter'); }, after: seen => without(seen, BOX) },
  'cut out and pasted elsewhere': { does(me) { me.select(BOX); me.key('x', CMD); me.key('v', CMD); me.key('ArrowDown'); me.key('Enter'); }, after: null, steps: 2 },
  ...Object.fromEntries([['left', -1, 0], ['right', 1, 0], ['up', 0, -1], ['down', 0, 1]].map(([way, dc, dr]) => [`everything one ${way}`,
    { does(me) { me.click('tool:size'); me.click(`do:${way}`); }, after: seen => (dr ? null : moved(seen, [0, 0, seen[0].length - 1, seen.length - 1], [dc, dr])) }])),
};
// The same with “Color it myself” pressed first: what a side of one's own is then has always been so.
async function byHand(t, source, does, more) {
  const me = await open(t, source, more);
  me.click('tab:body'); me.click('side:drawn');
  await me.heard(0, 'Color it myself');
  const n = me.told.length;
  await does(me);
  if (!more?.quiet) await me.heard(n, 'the same on a side of one’s own');
  const its = { source: me.now(), seen: await me.sees(), told: me.told.length - n };
  me.close();
  return its;
}
const seenSide = source => viewOf(source, 'side');

for (const [what, { does, after, steps = 1 }] of Object.entries(CHANGES)) test(`${what}: from then on the side is one’s own, in one step, and Undo and Redo have both`, async t => {
  for (const from of ['front', 'plain']) {
    const start = walker({ side: { from } }), me = await open(t, start), before = await me.sees(), paper = await me.sees(true);
    assert.ok(me.isSuggestion(), 'it’s shown as a suggestion');
    await does(me);
    const last = await me.heard(steps - 1, what), seen = await me.sees(), changed = differ(paper, await me.sees(true)), wanted = after?.(before);
    assert.equal(me.told.length, steps, `${from}: the host hears of one step`);
    assert.equal(last.side.from, 'drawn', from);
    assert.deepEqual(me.now(), last);
    if (wanted) assert.equal(said(seen), said(wanted), `${from}: what is on the grid`);
    assert.ok(changed.length, `${from}: something is different`);
    if (!what.startsWith('everything') && wanted) assert.equal(changed.length, differ(before, seen).length, `${from}: nothing is different around the picture`);
    assert.deepEqual([viewOf(last, 'front'), restOf(last)], [viewOf(start, 'front'), restOf(start)], `${from}: the front, and all else, is as it was`);
    assert.equal(me.isSuggestion(), false, 'and not as a suggestion any more');
    const hand = await byHand(t, start, async one => { await does(one); if (steps > 1) await one.heard(steps, what); });
    assert.deepEqual(seenSide(last), seenSide(hand.source), `${from}: the same as with “Color it myself” and then that`);
    assert.equal(said(seen), said(hand.seen));
    me.close();
    // (Another one, since the page is that of whoever was opened last.)
    const again = await open(t, start);
    await does(again); const own = await again.heard(steps - 1, what), then = await again.sees();
    for (let i = 0; i < steps; i++) { const n = again.told.length; again.click('undo'); await again.heard(n, 'Undo'); }
    assert.deepEqual([again.now(), again.off('undo'), again.isSuggestion()], [start, true, true], `${from}: Undo takes all of it back`);
    assert.equal(said(await again.sees()), said(before), `${from}: and the suggestion is there again`);
    for (let i = 0; i < steps; i++) { const n = again.told.length; again.click('redo'); await again.heard(n, 'Redo'); }
    assert.deepEqual([again.now(), again.off('redo'), again.isSuggestion()], [own, true, false], `${from}: Redo has both again`);
    assert.equal(said(await again.sees()), said(then));
    again.close();
  }
});

test('pasted from the front onto the suggestion: one step, and the side is one’s own', async t => {
  const start = walker(), me = await open(t, start, { view: 'front' });
  me.select([2, 6, 3, 7]); me.key('c', CMD); me.key('Escape');
  me.click('view:side');
  const before = await me.sees();
  assert.equal(me.told.length, 0, 'copying is no step');
  me.key('v', CMD); me.key('ArrowLeft'); me.key('ArrowLeft'); me.key('Enter');
  const last = await me.heard(0, 'pasted'), seen = await me.sees(), changed = inBox([0, 0, before[0].length - 1, before.length - 1]).filter(([c, r]) => seen[r][c] !== before[r][c]);
  assert.deepEqual([me.told.length, last.side.from], [1, 'drawn']);
  assert.ok(changed.length > 0 && changed.length <= 4, `only what was pasted is new: ${JSON.stringify(changed)}`);
  assert.ok(changed.every(([c, r]) => seen[r][c] === '#1f78c2'), 'and it’s the leg’s color');
  me.click('undo'); await me.heard(1, 'Undo');
  assert.deepEqual([me.now(), said(await me.sees())], [start, said(before)]);
});

test('a square colored, and erased again by hand: it’s one’s own all the same, in two steps', async t => {
  const start = walker(), me = await open(t, start), before = await me.sees();
  me.color(RED); me.stroke([[0, 0]]); await me.heard(0, 'the first stroke');
  me.click('tool:eraser'); me.stroke([[0, 0]]);
  const last = await me.heard(1, 'the second');
  assert.deepEqual([last.side.from, me.told.length, me.isSuggestion()], ['drawn', 2, false]);
  assert.equal(said(await me.sees()), said(before));
});

// ---------- what changes no square ----------
const NOTHING = {
  'looking at the front and at the side again': async me => { me.click('view:front'); await pause(); me.click('view:side'); },
  'another tool, another color, how wide the pencil is': me => { me.color(RED); for (const key of ['tip:2', 'tip:3', 'tool:eraser', 'tip:area', 'tool:fill', 'tool:picker', 'tool:select', 'tool:size', 'tool:pencil']) me.click(key); },
  'both sides at once, on and off': me => { me.click('tool:mirror'); me.click('tool:mirror'); },
  'taking a color up': me => { me.click('tool:picker'); me.stroke([[4, 3]]); },
  'selecting': me => { me.select(BOX); me.key('Enter'); },
  'selecting, and Escape': me => { me.select(BOX); me.key('Escape'); },
  'a selection that is pressed and not moved': me => { me.select(BOX); me.stroke([[2, 1]]); me.key('Enter'); },
  'a selection moved away and back': me => { me.select(BOX); me.key('ArrowLeft'); me.key('ArrowRight'); me.key('Enter'); },
  'a selection dragged away and back in one go': me => { me.select(BOX); me.stroke([[2, 1], [4, 3], [2, 1]]); me.key('Enter'); },
  'a selection moved, and Escape': me => { me.select(BOX); me.stroke([[2, 1], [4, 3]]); me.key('Escape'); me.key('Escape'); },
  'one that looks the same turned over': me => { me.select([4, 3, 6, 4]); me.clickOn(words('flipAcross')); me.key('Enter'); },
  'copying': me => { me.select(BOX); me.key('c', CMD); me.key('Enter'); },
  'copied, and pasted where it was': me => { me.select(BOX); me.key('c', CMD); me.key('v', CMD); me.key('Enter'); },
  'an empty place that is emptied': me => { me.select([0, 0, 1, 0]); me.key('Delete'); me.key('Enter'); },
  'the pencil in the color that is there': me => { me.click('tool:picker'); me.stroke([[4, 3]]); me.click('tool:pencil'); me.stroke([[4, 3], [5, 3], [6, 3]]); },
  'fill in the color that is there': me => { me.click('tool:picker'); me.stroke([[4, 3]]); me.click('tool:fill'); me.stroke([[4, 3]]); },
  'the eraser where nothing is': me => { me.click('tool:eraser'); me.stroke([[0, 0], [1, 0]]); },
  'the eraser for a whole area where nothing is': me => { me.click('tool:eraser'); me.click('tip:area'); me.stroke([[0, 0]]); },
  'a stroke, and Escape while it’s held': me => { me.color(RED); me.down([[4, 3], [5, 3]]); me.key('Escape'); me.pointer('up', [5, 3]); },
  'fill, and Escape while it’s held': me => { me.click('tool:fill'); me.color(RED); me.down([[4, 3]]); me.key('Escape'); me.pointer('up', [4, 3]); },
  'the eraser, and Escape while it’s held': me => { me.click('tool:eraser'); me.down([[4, 3], [5, 3]]); me.key('Escape'); me.pointer('up', [5, 3]); },
  'a stroke the system breaks off': me => { me.color(RED); me.down([[4, 3], [5, 3]]); send(me.find('grid'), 'pointercancel', { pointerId: 1, pointerType: 'mouse', isPrimary: true, button: -1, buttons: 0 }); },
  'its tabs, and how it moves': async me => { me.click('tab:moves'); await pause(); me.click('tab:body'); me.click('play:walk'); me.click('ground:dark'); },
};
for (const [what, does] of Object.entries(NOTHING)) test(`${what}: it stays a suggestion, and nothing is kept`, async t => {
  for (const from of ['front', 'plain']) {
    const start = walker({ side: { from } }), me = await open(t, start), before = await me.sees();
    await does(me); await pause(40);
    assert.deepEqual([me.now(), me.off('undo'), me.told.filter(one => !alike(one, start)).length], [start, true, 0], from);
    assert.equal(said(await me.sees()), said(before), from);
    assert.ok(me.isSuggestion());
    // And it still follows the front.
    me.click('view:front'); me.click('tool:fill'); me.color(VIOLET);
    const n = me.told.length;
    me.stroke([[4, 4]]);
    const next = await me.heard(n, 'its body in another color');
    assert.deepEqual(json(next.side), json(start.side), 'nothing is colored on its side');
    me.click('view:side');
    assert.ok((await me.sees()).flat().includes(VIOLET), `${from}: what is colored in front is on its side, too`);
    me.close();
  }
});

test('while a stroke is held it looks as on any drawing, and nobody hears of it', async t => {
  const start = walker(), me = await open(t, start), before = await me.sees();
  me.color(RED); me.down([[4, 3], [5, 3]]);
  assert.equal(said(await me.sees()), said(put(before, [[4, 3, RED], [5, 3, RED]])));
  assert.equal(me.told.length, 0);
  me.pointer('move', [6, 3]);
  assert.equal(said(await me.sees()), said(put(before, [[4, 3, RED], [5, 3, RED], [6, 3, RED]])));
  me.key('Escape');
  assert.equal(said(await me.sees()), said(before), 'Escape: the suggestion again');
  me.pointer('move', [6, 4]); me.pointer('up', [6, 4]);
  await pause(40);
  assert.deepEqual([me.now(), me.told.length, me.off('undo')], [start, 0, true]);
  assert.equal(said(await me.sees()), said(before));
});

test('something else is done, or the window closes, in the middle of the first stroke: the stroke is kept, and the side is one’s own', async t => {
  const ends = { 'the front': me => me.click('view:front'), 'another tool': me => me.click('tool:fill'), 'a tab': me => me.click('tab:moves'), 'who asks what is there': me => me.now(), 'the end': me => me.close() };
  for (const [what, end] of Object.entries(ends)) {
    const start = walker(), me = await open(t, start), before = await me.sees();
    me.color(RED); me.down([[4, 3], [5, 3]]);
    end(me);
    const last = await me.heard(0, what);
    assert.equal(last.side.from, 'drawn', what);
    assert.deepEqual(onIt(viewOf(last, 'side').art.map(row => row.split(' '))), onIt(put(before, [[4, 3, RED], [5, 3, RED]])), what);
    me.close();
  }
});

// ---------- the front, afterwards ----------
test('it’s made from the front as it is then: before the first stroke, and after an Undo of it', async t => {
  const start = walker(), me = await open(t, start), step = async (does, what) => { const n = me.told.length; does(); return me.heard(n, what); };
  const frontStroke = async (color, squares) => { me.click('view:front'); me.click('tool:pencil'); me.color(color); const last = await step(() => me.stroke(squares), 'a stroke in front'); me.click('view:side'); return last; };
  const count = async color => (await me.sees()).flat().filter(one => one === color).length;
  await frontStroke(VIOLET, [[4, 4], [5, 4]]);
  assert.ok(await count(VIOLET) > 0);
  const suggested = await me.sees();
  me.color(RED);
  const own = await step(() => me.stroke([[4, 3]]), 'the first stroke');
  assert.equal(said(await me.sees()), said(put(suggested, [[4, 3, RED]])), 'one’s own, with what was colored in front');
  // One's own stays as it is.
  const later = await frontStroke(GREEN, [[4, 1], [5, 1]]);
  assert.deepEqual(viewOf(later, 'side'), viewOf(own, 'side'));
  assert.equal(await count(GREEN), 0);
  // Both undone, and the front is colored again: the suggestion is made from that.
  await step(() => me.click('undo'), 'Undo'); await step(() => me.click('undo'), 'Undo');
  me.click('view:side');
  assert.equal(said(await me.sees()), said(suggested));
  const next = await frontStroke(GREEN, [[4, 1], [5, 1]]);
  assert.equal(next.side.from, 'front');
  assert.deepEqual([await count(GREEN) > 0, await count(VIOLET) > 0, await count(RED)], [true, true, 0]);
  assert.ok(me.off('redo'), 'what was undone can’t come back over that');
});

// ---------- what goes along, and the other ways ----------
test('eyes, legs and arms come along where they are found, and can be told from then on', async t => {
  const armed = allNamed(drawing(['..BBBBBB..', '.BBBBBBBB.', 'DBKBBBBKBD', 'DBBBBBBBBD', '.BBBBBBBB.', '..BBBBBB..', '..DD..DD..', '..DD..DD..'], { kind: 'legs', eyes: marked([2, 2, 2, 2], [7, 2, 7, 2]), legs: marked([2, 6, 3, 7], [6, 6, 7, 7]), arms: marked([0, 2, 0, 3], [9, 2, 9, 3]) }));
  for (const start of [walker(), armed]) {
    const me = await open(t, start), does = one => { one.color(RED); one.stroke([[4, 4]]); };
    me.click('tab:body');
    assert.deepEqual(me.keys().filter(key => key.startsWith('known:')), [], 'its parts wait until it’s one’s own');
    does(me);
    const last = await me.heard(0, 'the first stroke'), hand = await byHand(t, start, does);
    assert.deepEqual(PARTS.map(part => json(last.side[part] ?? null)), PARTS.map(part => json(hand.source.side[part] ?? null)));
    assert.equal(last.side.eyes.boxes?.length, 2);
  }
});

test('eyes and arms that were chosen, not colored, are seen on the suggestion as they are after the first stroke', async t => {
  const wrong = [];
  for (const [name, make] of everybody()) {
    const source = make();
    if (!source || source.faces || !['copy of byte', 'copy of dog', 'copy of cow', 'copy of ghost', 'copy of tardigrade'].some(one => name.endsWith(one))) continue;
    for (const from of ['front', 'plain']) {
      const me = await open(t, allNamed({ ...source, side: { from } }), { isAll: true }), before = await me.sees(), at = inBox([0, 0, before[0].length - 1, before.length - 1]).find(one => !isOn(before, one));
      me.color(RED); me.stroke([at]);
      await me.heard(0, 'the first stroke');
      const others = differ(put(before, [[...at, RED]]), await me.sees());
      if (others.length) wrong.push(`${name}, side from ${from}: ${others.length} squares more, ${JSON.stringify(others)}`);
      me.close();
    }
  }
  assert.equal(wrong.length, 0, `these change with a stroke elsewhere:\n${wrong.join('\n')}`);
});

test('with the front’s face left out: what is shown is what becomes one’s own', async t => {
  const start = walker(), me = await open(t, start), faced = await me.sees();
  me.click('tab:body'); me.click('side:plain');
  const plain = await me.heard(0, 'without the face'), before = await me.sees();
  assert.equal(plain.side.from, 'plain');
  assert.notEqual(said(before), said(faced));
  assert.ok(!before.flat().includes('#1b2a40'), 'no eyes');
  me.color(RED); me.stroke([[4, 4]]);
  const last = await me.heard(1, 'the first stroke');
  assert.equal(last.side.from, 'drawn');
  assert.equal(said(await me.sees()), said(put(before, [[4, 4, RED]])));
  me.click('undo'); await me.heard(2, 'Undo');
  assert.deepEqual(me.now(), plain, 'Undo: still without the face');
});

test('nothing is colored in front: there is no suggestion, it says so, and nothing can be colored', async t => {
  const start = emptySource('noLegs', 12, 12), me = await open(t, start);
  assert.ok(me.says().includes(words('sideEmpty')), me.says());
  assert.ok(!me.says().includes(words('sideSuggestion')));
  for (const tool of ['tool:pencil', 'tool:fill', 'tool:eraser']) {
    if (!me.off(tool)) me.click(tool);
    if (tool !== 'tool:eraser') me.color(RED);
    me.stroke([[3, 3], [4, 3]]); await pause(30);
  }
  assert.deepEqual([me.now(), me.told.filter(one => !alike(one, start)).length], [start, 0]);
});

test('the line over the grid says that it’s a suggestion, with a button to start with nothing', async t => {
  const start = walker(), me = await open(t, start);
  assert.ok(me.says().includes('This is a suggestion. Color on it, or start with nothing.'), me.says());
  assert.ok(me.find('tip:1') && me.find('tip:2'), 'how wide the pencil is, is there beside it');
  me.clickOn('Start empty');
  const last = await me.heard(0, 'Start empty'), seen = await me.sees();
  assert.equal(last.side.from, 'drawn');
  assert.ok(seen.flat().every(color => color === '.'), said(seen));
  assert.ok(!me.says().includes(words('sideSuggestion')) && !me.named('Start empty'));
  me.color(RED); me.stroke([[4, 4]]); await me.heard(1, 'a stroke');
  assert.deepEqual((await me.sees()).flat().filter(color => color !== '.'), [RED]);
  me.click('undo'); await me.heard(2, 'Undo'); me.click('undo'); await me.heard(3, 'Undo');
  assert.deepEqual([me.now(), me.off('undo')], [start, true]);
  assert.ok(me.says().includes(words('sideSuggestion')) && me.named('Start empty'));
  me.click('view:front'); await pause();
  assert.ok(!me.says().includes(words('sideSuggestion')) && !me.named('Start empty'), 'in front it isn’t there');
});

test('a side somebody colored goes only after a question, as before', async t => {
  const start = walker(), me = await open(t, start);
  me.color(RED); me.stroke([[4, 4]]);
  const own = await me.heard(0, 'the first stroke');
  me.click('tab:body'); me.click('side:front'); await pause();
  assert.ok(me.says().includes(words('sideGoes')), 'it asks');
  assert.deepEqual(me.now(), own);
  me.clickOn(words('sideKeep')); await pause();
  assert.deepEqual([me.now(), me.told.length], [own, 1]);
  me.click('side:front'); await pause(); me.clickOn(words('sideGo'));
  const last = await me.heard(1, 'made from the front again');
  assert.deepEqual(json(last.side), json(start.side));
  assert.ok(me.isSuggestion());
});

test('both sentences are there in every language', async () => {
  const { readdir, readFile } = await import('node:fs/promises'), folder = new URL('../i18n/', import.meta.url), all = (await readdir(folder)).filter(name => name.endsWith('.json')), said = new Set();
  assert.equal(all.length, 9);
  for (const name of all) {
    const texts = JSON.parse(await readFile(new URL(name, folder), 'utf8')), found = key => { let text = null; (function look(value) { for (const [at, one] of Object.entries(value)) if (typeof one === 'object' && one) look(one); else if (at.endsWith(key)) text = one; })(texts); return text; };
    for (const key of ['editor.sideSuggestion', 'editor.sideStartEmpty']) { const text = found(key); assert.ok(text && text !== STRINGS[key] && !said.has(text), `${name}: ${key} is ${text}`); said.add(text); }
    if (name === 'de.json') assert.deepEqual([found('editor.sideSuggestion'), found('editor.sideStartEmpty')], ['Das ist ein Vorschlag. Mal darauf weiter oder fang leer an.', 'Leer anfangen']);
  }
});

// ---------- any companion, any first stroke ----------
const RUNS = Number(process.env.SIDE_RUNS ?? 40), SEED = Number(process.env.SIDE_SEED ?? 0);
test(`whatever companion it is and whatever comes first: only the changed squares are different (${RUNS} by chance, from ${SEED})`, async t => {
  const wrong = [], met = {}, ours = everybody();
  for (let run = SEED; run < SEED + RUNS; run++) {
    const did = [];
    await anyRun(t, run, did, met, ours).catch(e => wrong.push(`run ${run}, ${did.join(', ')}: ${e.message}`));
  }
  t.diagnostic(JSON.stringify(met));
  assert.equal(wrong.length, 0, `${wrong.length} went wrong:\n${wrong.join('\n\n')}`);
  if (RUNS >= 40) for (const what of ['pencil', 'eraser', 'fill', 'moved', 'turned', 'emptied', 'nothing']) assert.ok(met[what], `${what} was met: ${JSON.stringify(met)}`);
});
async function anyRun(t, run, did, met, ours) {
  const random = randomFrom(seedOf(`side ${run}`)), whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), one = list => list[whole(0, list.length - 1)], chance = p => random() < p;
  let source = null, who = '';
  while (!source) { const kind = random(); if (kind < 0.5) { who = 'a walker'; source = anyWalker(whole(0, 1e6)); } else if (kind < 0.7) { who = 'any drawing'; source = anySource(whole(0, 1e6)); } else { const [name, make] = one(ours); who = name; source = make(); } if (source?.faces) source = null; }
  const start = allNamed({ ...source, side: { from: chance(0.75) ? 'front' : 'plain' } });
  did.push(`${who}, side from ${start.side.from}`);
  const isReady = PARTS.some(part => start.front[part]?.how === 'added');
  const me = await open(t, start, { isAll: true }), before = await me.sees(), [w, h] = me.size(), colors = me.keys().filter(key => key.startsWith('color:') && key !== 'color:+').map(key => (start.colors[key.slice(6)] ?? key.slice(6)).toLowerCase());
  const any = () => [whole(0, w - 1), whole(0, h - 1)], drawn = inBox([0, 0, w - 1, h - 1]).filter(at => isOn(before, at)), place = () => (drawn.length && chance(0.7) ? one(drawn) : any());
  const box = () => { const [c, r] = place(); return [c, r, Math.min(w - 1, c + whole(0, 5)), Math.min(h - 1, r + whole(0, 5))]; };
  if (!me.says().includes(words('sideSuggestion'))) {
    // Without a suggestion the first stroke begins an empty one, or it's locked with words for it.
    count(met, 'no suggestion'); did.push('no suggestion');
    me.close(); return;
  }
  // Something that changes nothing first, now and then.
  for (let i = whole(0, 2); i > 0; i--) { const what = one(['another tool, another color, how wide the pencil is', 'taking a color up', 'selecting', 'looking at the front and at the side again', 'both sides at once, on and off']); did.push(what);
    if (what === 'taking a color up') { me.click('tool:picker'); me.stroke([place()]); } else if (what === 'selecting') { me.select(box()); me.key('Escape'); } else await NOTHING[what](me); }
  await pause();
  assert.deepEqual([me.now(), me.told.length], [start, 0], 'nothing is kept of that');
  assert.equal(said(await me.sees()), said(before), 'nor different on the grid');
  const act = one(['pencil', 'pencil', 'eraser', 'fill', 'moved', 'turned', 'turned', 'emptied', 'everything']);
  let does, wanted, squares;
  if (act === 'pencil' || act === 'eraser') {
    const [c, r] = place(), line = Array.from({ length: whole(1, 4) }, (_, i) => [Math.min(w - 1, c + i), r]), color = act === 'eraser' ? '.' : one([RED, one(colors)]);
    did.push(`${act} ${color} ${JSON.stringify(line)}`);
    does = me => { me.click(`tool:${act}`); me.click('tip:1'); if (act === 'pencil') me.color(color); me.stroke(line); };
    squares = line; wanted = put(before, line.map(at => [...at, color]));
  } else if (act === 'fill') {
    const at = place(), color = one([RED, one(colors)]);
    did.push(`fill ${color} ${at}`);
    does = me => { me.click('tool:fill'); me.color(color); me.stroke([at]); };
    squares = areaAt(before, at); wanted = put(before, squares.map(q => [...q, color]));
  } else if (act === 'everything') {
    const way = one(['left', 'right', 'up', 'down']); did.push(`everything ${way}`);
    does = me => { me.click('tool:size'); if (!me.off(`do:${way}`)) me.click(`do:${way}`); };
  } else {
    const at = box(), way = one(['across', 'over']), room = { ArrowLeft: at[0] > 0, ArrowUp: at[1] > 0, ArrowRight: at[2] < w - 1, ArrowDown: at[3] < h - 1 }, by = one(Object.keys(room).filter(key => room[key]));   // (none goes over the edge)
    did.push(`${act} ${JSON.stringify(at)} ${act === 'moved' ? by : act === 'turned' ? way : ''}`);
    does = me => { me.select(at); if (act === 'moved') { if (by) me.key(by); } else if (act === 'turned') { const button = me.named(words(way === 'across' ? 'flipAcross' : 'flipOver')); if (button) me.press(button); } else me.key('Delete'); me.key('Enter'); };
    // (An empty selection isn't one: there is nothing to move.)
    wanted = act === 'moved' ? moved(before, at, { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[by] ?? [0, 0]) : act === 'turned' ? turned(before, at, way === 'across' ? 'across' : 'down') : without(before, at);
  }
  await does(me); await pause(30);
  const last = me.now(), seen = await me.sees(), isOwn = last.side.from === 'drawn', isOther = said(seen) !== said(before);
  assert.equal(me.told.length, Number(isOwn), `one step when it’s one’s own, else none: ${me.told.length}, ${last.side.from}`);
  if (!isReady) {
    if (wanted) assert.equal(said(seen), said(wanted), `the squares\n${said(before)}\nbecame\n${said(seen)}\ninstead of\n${said(wanted)}`);
    assert.equal(isOwn, isOther, isOther ? 'something changed, so it’s one’s own' : 'nothing changed, so it’s a suggestion still');
  }
  if (squares) {
    // (What of its ready parts is seen only on a side of one's own has the test above.)
    const own = isReady ? (await byHand(t, start, () => {}, { quiet: true, isAll: true })).seen : before;
    const others = differ(before, seen).filter(([c, r]) => own[r][c] === before[r][c] && !squares.some(q => q[0] === c && q[1] === r));
    assert.deepEqual(others, [], `no other square is different\n${said(before)}\nbecame\n${said(seen)}`);
  }
  assert.deepEqual([viewOf(last, 'front'), restOf(last)], [viewOf(start, 'front'), restOf(start)], 'the front and the rest');
  count(met, isOther ? act : 'nothing');
  if (isOwn) {
    me.click('undo'); await me.heard(1, 'Undo');
    assert.deepEqual(me.now(), start, 'Undo');
    assert.equal(said(await me.sees()), said(before), 'Undo, on the grid');
    me.click('redo'); await me.heard(2, 'Redo');
    assert.deepEqual(me.now(), last, 'Redo');
    assert.equal(said(await me.sees()), said(seen), 'Redo, on the grid');
  } else assert.deepEqual([last, me.off('undo')], [start, true]);
  me.close();
  if (isOwn) {
    const hand = await byHand(t, start, does, { isAll: true });
    assert.deepEqual(seenSide(last), seenSide(hand.source), 'the same as with “Color it myself” first');
  }
}
function count(met, what) { met[what] = (met[what] ?? 0) + 1; }
