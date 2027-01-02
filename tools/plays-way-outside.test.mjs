// Animations of one's own in the editor of a companion, as somebody meets them: from the tab "Animations" to the screen
// they're made on, and back whichever way. Only the buttons on the page and what the host is told are used, so nothing of
// how it's built stands in here. What is held against it is that nothing somebody colored is lost.
//   node --test tools/plays-way-outside.test.mjs                         WAY_RUNS=200 WAY_SEED=0: so many by chance, from this one on
import { on, openPage, press, send, type, until } from './lib/pretend-page.mjs';   // (first: it sets up a page without a browser)
import assert from 'node:assert/strict';
import test from 'node:test';
import { isDeepStrictEqual as alike } from 'node:util';
import { launchBrowser, openTarget, serve } from '../web/test/harness.mjs';

// ---------- a page on which an editor can be opened ----------
class Watcher { observe() {} unobserve() {} disconnect() {} }
const PLACE = { width: 800, height: 600 };                    // (where the grid is laid out: it asks for the room it has)
class SizeWatcher extends Watcher {
  constructor(does) { super(); this.does = does; }
  observe(target) { setTimeout(() => this.does?.([{ target, contentRect: { left: 0, top: 0, ...PLACE } }], this)); }
  disconnect() { this.does = null; }
}
const { prototype } = document.createElement('div').constructor, { querySelectorAll, getBoundingClientRect } = prototype;
Object.defineProperties(prototype, Object.getOwnPropertyDescriptors({ clientWidth: PLACE.width, clientHeight: PLACE.height, offsetWidth: PLACE.width, offsetHeight: PLACE.height,
  before(...nodes) { for (const one of nodes) this.parentNode.insertBefore(one, this); },
  get disabled() { return this.hasAttribute('disabled'); }, set disabled(is) { if (is) this.setAttribute('disabled', ''); else this.removeAttribute('disabled'); },
  querySelectorAll(selector) { return selector === '*' ? [...this.inside()] : querySelectorAll.call(this, selector); },
  getBoundingClientRect() {
    const [left, top, width, height] = ['left', 'top', 'width', 'height'].map(side => parseFloat(this.style[side]));
    return width ? { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top } : getBoundingClientRect.call(this);
  } }));
Object.assign(globalThis, { IntersectionObserver: Watcher, ResizeObserver: SizeWatcher, location: { origin: 'https://app.test' },
  getComputedStyle: () => ({ direction: 'ltr', colorScheme: 'light', getPropertyValue: () => '' }),
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {} });

const { createEditor } = await import('../maker/editor/editor.js'), { checkDesign } = await import('../maker/stage-check.js'), { build } = await import('../maker/plans/free.js');
const { addSkin, cleanSource, emptySource, keepPlay, MOST, pickedOf, pickPlay } = await import('../maker/source.js'), { hasRoom } = await import('../maker/room.js');
const { bytesIn, LIMITS, readDraft, readMade, writeDraft, writeMade } = await import('../engine/made-file.js'), { PAINT_LETTERS } = await import('../engine/made-source.js'), { MADE_MOVES } = await import('../engine/made-moves.js');
const { STRINGS } = await import('../ui/strings.js'), { createDrawingMenu } = await import('../ui/drawing.js'), { createUndo } = await import('../ui/undo.js');
const { allNamed, calledOtherwise, drawing, marked } = await import('./lib/drawn-sources.mjs'), { animated, flat, given: put, lettersOf, playId } = await import('./lib/made-plays.mjs'), { coloredFor, crowded } = await import('./lib/made-skins.mjs'), { keptApp } = await import('./lib/kept-app.mjs');
const { randomFrom, seedOf } = await import('../preview/gallery/random.js');

const pause = (ms = 25) => new Promise(done => setTimeout(done, ms));
const words = (name, vars = {}) => { const all = STRINGS[`editor.${name}`]; return (typeof all === 'object' ? all[vars.n === 1 ? 'one' : 'other'] : all).replace(/\{(\w+)\}/g, (_, at) => vars[at]); };
const RED = '#e5484d', YELLOW = '#ffd34e', GREEN = '#2f9e5b', VIOLET = '#8a5cd6';   // (all of them in the row of colors)

// ---------- companions to begin with ----------
// (Each of their colors has a name, as in the app.)
const given = (source, ...answers) => allNamed(put(source, ...answers));
const ROWS = ['..BBBBBB..', '.BBBBBBBB.', '.BKBBBBKB.', '.BBBBBBBB.', '.BBBBBBBB.', '..BBBBBB..', '..DD..DD..', '..DD..DD..'];
const walker = (more = {}) => allNamed(drawing(ROWS, { kind: 'legs', eyes: marked([2, 2, 2, 2], [7, 2, 7, 2]), legs: marked([2, 6, 3, 7], [6, 6, 7, 7]), ...more }));
const sided = () => walker({ side: { art: ROWS.map(row => row.replace('K', 'B')), eyes: marked([7, 2, 7, 2]), legs: marked([2, 6, 3, 7], [6, 6, 7, 7]) } });
const floater = () => walker({ kind: 'floats', height: 3 });
// The companion with one animation of its own for this moment, picked or not.
const withOne = (as, { picked = true, source = as === 'fly' ? floater() : walker(), n = 1 } = {}) => { const next = { ...given(source, animated(source, as, n)), picks: source.picks }; return picked ? pickPlay(next, playId(n)) : next; };

// ---------- what a source says, without a letter in it: those may change ----------
// (Nor what a color is called: one that is new in an animation has a name by chance. That the others have theirs still: calledOtherwise.)
const seen = (source, art) => art.map(row => [...row].map(ch => (ch === '.' ? '.' : source.colors[ch] ?? '?')).join(' '));
const playsOf = source => (source.plays ?? []).map(({ pictures, ...play }) => ({ ...play, pictures: pictures.map(({ art, ...one }) => ({ ...one, art: seen(source, art) })) }));
const playIn = (source, id) => playsOf(source).find(one => one.id === id) ?? null;
const pickedIn = source => pickedOf(source).map(one => one.id ?? one);
const bodyOf = ({ plays, picks, colors, names, follows, ...rest }) => { const view = one => (one?.art ? { ...one, art: seen({ colors }, one.art) } : one); return { ...rest, front: view(rest.front), side: view(rest.side) }; };
// What the companion does then, its own animations among it.
const movesOf = source => { const { moves, plays = [] } = build(source, { name: 'Pebble' }).design; return { ...moves, plays: plays.map(({ id, as }) => `${as} ${id}`) }; };
const at = (play, picture, [c, r]) => play.pictures[picture].art[r].split(' ')[c];
// Where a square of a kept picture is on the paper, which has room around it: the middle over the middle, the feet at the bottom.
const onPaper = ([c, r], [w, h], [wide, high]) => [c + Math.floor(wide / 2) - Math.floor(w / 2), r + high - h];
const sizeOf = (play, picture = 0) => { const { art } = play.pictures[picture]; return [art[0].split(' ').length, art.length]; };

// ---------- a person with the editor of a companion ----------
// keeps(source, n): what the host answers to the n-th it's told. uses(value): what it does with "Use it".
async function open(t, source, { name = 'Pebble', page = openPage(), place = page.body, keeps = async () => true, uses = async () => {}, ...more } = {}) {
  const told = [], used = [], went = [];
  const editor = createEditor(place, { source, name, check: checkDesign, onBack: () => went.push('back'), onDone: value => { used.push(value); return uses(value); }, ...more,
    onChange(next, its) {
      if (next) assert.ok(alike(cleanSource(JSON.parse(JSON.stringify(next))), JSON.parse(JSON.stringify(next))), 'what the host is told can be read again, all of it');
      told.push({ source: next, name: its });
      return keeps(next, told.length);
    } });
  let gone = false;
  const close = () => { if (!gone) { gone = true; editor.destroy(); } };
  t.after(close);
  const me = Object.assign(personAt(page, place, editor, told), { used, went, close });
  if (source) await me.laid();
  return me;
}
// What they see and do. place: where the editor stands on the page. told: what its host heard, [{ source, name }].
function personAt(page, place, editor, told) {
  const isSeen = el => { for (let up = el; up?.nodeType === 1; up = up.parentNode) if (up.hidden || up.style.display === 'none') return false; return true; };
  const find = key => place.querySelectorAll(`[data-focus="${key}"]`).find(isSeen) ?? null;
  const me = {
    page, place, editor, told, find,
    keys: () => place.querySelectorAll('[data-focus]').filter(isSeen).map(el => el.dataset.focus),
    last: () => told.at(-1)?.source, now: () => editor.now().source,
    off: key => !find(key) || find(key).disabled === true || find(key).getAttribute('aria-disabled') === 'true',
    // A click like a mouse's: a pointer that comes down and goes up, and then the click.
    click(key) {
      const el = find(key);
      if (!el) throw new Error(`There is no ${key} among: ${me.keys().join(' ')}`);
      if (el.disabled) throw new Error(`${key} can’t be pressed`);
      send(el, 'pointerdown', { pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1 }); el.focus(); send(el, 'pointerup', { pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 0 });
      el.click();
    },
    // The same once it can be pressed: the bar is brought up to date with the next frame.
    async press(key) { await until(() => !me.off(key), `${key} can be pressed`); me.click(key); },
    async undoAll() { for (await pause(); !me.off('undo'); await pause()) me.click('undo'); },
    pictures: () => !!find('row:add'), making: () => me.keys().some(key => key.startsWith('begin:')) || !!find('row:add'),
    // What stands on the screen that is seen.
    says: () => { const screen = place.querySelectorAll('.companion-editor').find(isSeen), out = []; (function read(el) { if (!isSeen(el)) return; for (const one of el.childNodes) { if (one.nodeType === 3) out.push(one.textContent); else read(one); } for (const key of ['title', 'aria-label']) if (el.getAttribute(key)) out.push(el.getAttribute(key)); if (el.title) out.push(el.title); })(screen); return out.join('\n'); },
    size: () => find('grid').getAttribute('aria-label').match(/\d+/g).slice(-2).map(Number),
    pointer(kind, [c, r]) {
      const grid = find('grid'), box = grid.getBoundingClientRect(), sq = parseFloat(grid.style['--sq']);
      return send(grid, `pointer${kind}`, { pointerId: 1, pointerType: 'mouse', isPrimary: true, button: kind === 'move' ? -1 : 0, buttons: kind === 'up' ? 0 : 1, clientX: box.left + (c + 0.5) * sq, clientY: box.top + (r + 0.5) * sq });
    },
    // (One that something has already stands there by its letter.)
    color(hex) { const { colors } = editor.now().source, letter = Object.keys(colors).find(ch => colors[ch].toLowerCase() === hex && find(`color:${ch}`)); me.click(!find(`color:${hex}`) && letter ? `color:${letter}` : `color:${hex}`); if (find('tool:mirror')?.getAttribute('aria-pressed') === 'true') me.click('tool:mirror'); },
    stroke(...squares) { me.pointer('down', squares[0]); for (const one of squares.slice(1)) me.pointer('move', one); me.pointer('up', squares.at(-1)); },
    // One thing somebody does, up to the host hearing of it and the page showing it.
    async step(does, what = String(does)) { const n = told.length; await does(); await until(() => told.length > n, `the host is told: ${what}`); await pause(); return me.last(); },
    async laid() { await until(() => find('grid')?.style['--sq'], 'the grid is laid out'); },
    async tab() { me.click('tab:moves'); await until(() => find('own:make'), 'the way to one of its own'); },
    async row(as) { if (!find(`own:make:${as}`) && find(`moment:${as}`)) { me.click(`moment:${as}`); await until(() => find(`moment:${as}`), as); } await pause(); },
    // Begins a new one, for this moment, in this way. (The way on top asks nobody what it's for: one for another moment than now and
    // then begins in that one's row.)
    async make(as, way, from = 'own:make') {
      if (from === 'own:make' && as && as !== 'idle') { await me.row(as); from = `own:make:${as}`; }
      me.click(from);
      await until(() => me.keys().some(key => key.startsWith('begin:')), 'ways to begin');
      if (as && from !== 'own:make') { me.click('when:change'); me.click(`when:${as}`); }
      const [first] = me.keys().filter(key => key.startsWith('begin:'));
      me.click(way ? `begin:${way}` : first);
      await me.laid();
      await me.changePace();
      return me.last().plays.at(-1).id;
    },
    changePace() { return me.step(() => me.click(find('pace:quick').getAttribute('aria-pressed') === 'true' ? 'pace:normal' : 'pace:quick'), 'change the first hold'); },
    async change(id) { me.click(`own:change:${id}`); await until(me.pictures, 'its pictures'); await me.laid(); },
    // (Out of one that was begun in there the way back leads over what it could begin with.)
    async home(back = () => me.click('back')) { await pause(); if (me.keys().some(key => key.startsWith('begin:'))) back(); await until(() => !me.making() && find('tab:moves'), 'the companion again'); },
  };
  return me;
}
// The places of the painted squares of a picture, and of the empty ones.
const squares = (play, picture, empty = false) => play.pictures[picture].art.flatMap((row, r) => row.split(' ').flatMap((color, c) => ((color === '.') === empty ? [[c, r]] : [])));

test('from the button at the top to pictures, and every step there is the host’s at once', async t => {
  const start = withOne('sleep'), me = await open(t, start), [other] = playsOf(start);
  await me.tab();
  const id = await me.make('idle', 'hop');
  const companion = what => {
    const last = me.last();
    assert.equal(me.told.at(-1).name, 'Pebble', what);
    assert.deepEqual([bodyOf(last), last.picks, playIn(last, other.id)], [bodyOf(start), start.picks, other], `${what}: the companion around it is as it was`);
    assert.deepEqual(calledOtherwise(start, last), [], `${what}: and so is what its colors are called`);
    assert.equal(last.plays.length, 2, what);
    assert.ok(alike(last, me.now()), `${what}: and now() says the same`);
    return playIn(last, id);
  };
  let play = companion('begun');
  const { length: many } = play.pictures;
  assert.ok(many > 1);
  me.color(RED);
  await me.step(() => me.stroke([0, 0], [1, 0]));
  play = companion('colored');
  assert.deepEqual([at(play, 0, [0, 0]), at(play, 0, [1, 0])], [RED, RED]);
  me.click(me.keys().filter(key => key.startsWith('picture:'))[1]); await pause();
  me.color(GREEN);
  await me.step(() => me.stroke([2, 1]));
  play = companion('colored in the second');
  assert.deepEqual([at(play, 0, [0, 0]), at(play, 1, [2, 1]), at(play, 1, [0, 0])], [RED, GREEN, '.']);
  await me.step(() => me.click('row:add')); assert.equal(companion('one more').pictures.length, many + 1);
  await me.step(() => me.click('row:trash')); assert.equal(companion('one less').pictures.length, many);
  await me.step(() => me.click('pace:slow')); companion('slower');
  await me.step(() => { type(me.find('name'), 'Hello'); press(me.find('name'), 'Enter'); }); assert.equal(companion('named').name, 'Hello');
  await me.step(() => me.press('undo')); assert.notEqual(companion('undone').name, 'Hello');
  assert.equal(me.place.querySelector('.companion-editor'), me.place.querySelectorAll('.companion-editor').find(el => el.contains(me.find('row:add'))), 'the first editor on the page is the one that is seen');
  assert.equal(me.place.querySelectorAll('.companion-editor').length, 2, 'and the companion’s stays on it');
});

// ---------- every way out ----------
const hide = () => { document.hidden = true; send(document, 'visibilitychange'); document.hidden = false; };
const escape = me => press(me.find('grid') ? on() : me.place, 'Escape');
// what it does, and whether the button of the mouse can still be down then (an Escape takes back what isn't finished)
const WAYS = {
  'Use it': async me => { await until(() => !me.off('use'), '“Use it” can be pressed'); me.click('use'); await me.home(); },
  Back: async me => { me.click('back'); await me.home(); },
  // (The first one closes what is said beside the pictures, when there is something.)
  'the key Escape': async me => { if ([1, 2].some(n => me.says().includes(words('play.least', { n })))) escape(me); escape(me); await me.home(() => escape(me)); },
  'the window that closes': async me => { me.editor.now(); await me.editor.using(); me.close(); },
  'an end without a word': async me => me.close(),
  'a page that is hidden': async () => hide(),
};
for (const [way, leave] of Object.entries(WAYS)) for (const held of way === 'the key Escape' ? [false] : [false, true]) {
  test(`${way}, right after ${held ? 'and in the middle of ' : ''}a stroke: the stroke is there, in a new one and in one that is changed`, async t => {
    for (const as of ['walk', 'idle']) for (const before of ['new', 'picked', 'not picked']) {
      const what = `${as}, ${before}`, start = before === 'new' ? walker() : withOne(as, { picked: before === 'picked' }), me = await open(t, start);
      await me.tab();
      let id = start.plays?.[0].id;
      if (before === 'new') id = await me.make(as); else { await me.row(as); await me.change(id); }
      me.color(VIOLET);
      const [w] = me.size();
      if (held && way !== 'Use it' && way !== 'Back') { me.pointer('down', [0, 0]); me.pointer('move', [w - 1, 0]); } else if (held) { me.stroke([0, 0]); me.pointer('down', [w - 1, 0]); } else me.stroke([0, 0], [w - 1, 0]);
      await leave(me);
      const last = me.last(), play = playIn(last, id);
      assert.deepEqual([at(play, 0, [0, 0]), at(play, 0, [w - 1, 0])], [VIOLET, VIOLET], what);
      assert.deepEqual([bodyOf(last), calledOtherwise(start, last)], [bodyOf(start), []], what);
      assert.deepEqual(pickedIn(last), way === 'Use it' || before === 'picked' ? [id] : [], `${what}: picked`);
      assert.equal(me.used.length, 0, 'and the companion itself isn’t handed over by that');
      assert.deepEqual(me.went, [], 'nor left');
      me.close();
      assert.ok(alike(me.last(), last), `${what}: closing it changes nothing any more`);
    }
  });
}

test('back from it they are in the tab again, in the row of that moment, the keyboard on that animation', async t => {
  for (const way of ['Use it', 'Back', 'the key Escape']) for (const as of ['walk', 'sleep', 'attack', 'idle']) {
    const me = await open(t, walker());
    await me.tab();
    const id = await me.make(as);
    await WAYS[way](me);
    assert.equal(me.page.focus(), `own:${id}`, `${way}, ${as}`);
    assert.ok(me.find(`own:change:${id}`) && me.find(`own:delete:${id}`) && me.find(`own:make:${as}`), 'with what can be done with it');
    me.close();
  }
});

test('nobody has begun: every way back leads to what opened it, and nothing was said, kept or done', async t => {
  for (const from of ['own:make', 'own:make:sleep']) for (const way of ['Back', 'the key Escape']) {
    const start = withOne('sleep'), me = await open(t, start);
    await me.tab(); await me.row('sleep');
    me.click(from);
    await until(() => me.making(), 'its first question');
    assert.deepEqual([!!me.find('when:sleep'), !!me.find('when:change')], [false, from !== 'own:make'], 'nothing about when it plays, or the moment of the row');
    if (from !== 'own:make') { me.click('when:change'); assert.equal(me.find('when:sleep').getAttribute('aria-checked'), 'true', 'the moment of the row is chosen'); }
    assert.equal(me.now(), start);
    me.click('use');                                         // (at once, and once more when it says that it can't)
    await until(() => me.off('use'), 'there is nothing to use yet');
    me.click('use'); await pause();
    assert.ok(me.making(), 'a press on “Use it” does nothing yet');
    await WAYS[way](me);
    assert.equal(me.page.focus(), from, way);
    assert.equal(me.now(), start, 'the very same');
    assert.ok(me.told.every(one => one.source === start), 'the host hears of nothing else');
    assert.ok(me.off('undo') && me.off('redo'));
    assert.deepEqual(me.went, [], 'the editor of the companion stays open');
    me.close();
  }
});

test('an Escape takes back what isn’t finished first, and only the next one leaves', async t => {
  const me = await open(t, walker());
  await me.tab();
  const id = await me.make('idle', 'still');
  me.color(RED);
  await me.step(() => me.stroke([0, 0]));
  me.pointer('down', [2, 0]); me.pointer('move', [3, 0]);
  escape(me);
  await pause();
  assert.ok(me.pictures(), 'still on its pictures');
  assert.deepEqual([[0, 0], [2, 0], [3, 0]].map(where => at(playIn(me.now(), id), 0, where)), [RED, '.', '.']);
  me.pointer('up', [3, 0]);
  escape(me);
  await me.home();
  assert.equal(at(playIn(me.last(), id), 0, [0, 0]), RED);
  escape(me);                                                  // (the row that is open)
  assert.equal(escape(me).defaultPrevented, false, 'on the companion Escape is the host’s again');
});

// ---------- Undo and Redo ----------
const undo = me => press(on(), 'z', { metaKey: true }), redo = me => press(on(), 'z', { metaKey: true, shiftKey: true });
test('a visit is one step of the companion: Undo takes all of it back, Redo has it again', async t => {
  for (const way of ['Use it', 'Back', 'the key Escape']) for (const before of ['new', 'picked', 'not picked']) {
    const first = before === 'new' ? walker() : withOne('sleep', { picked: before === 'picked' }), what = `${way}, ${before}`, me = await open(t, first);
    me.color(YELLOW);
    const second = await me.step(() => me.stroke([4, 3]));      // (a step of the companion's own before it)
    await me.tab(); await me.row('sleep');
    if (before === 'new') await me.make('sleep'); else await me.change(playId(1));
    me.color(RED);
    for (const where of [[0, 0], [1, 0], [2, 0]]) await me.step(() => me.stroke(where));
    await me.step(() => me.click('row:add'));
    await WAYS[way](me);
    const third = me.now(), steps = [];
    assert.ok(alike(me.last(), third), what);
    assert.ok(!alike(third, second));
    for (const [key, wanted] of [['undo', second], ['undo', first], ['redo', second], ['redo', third], ['undo', second]]) {
      await me.step(() => me.press(key), `${what}: ${key}`);
      steps.push(me.now() === wanted && me.last() === wanted);
    }
    assert.deepEqual(steps, Array(5).fill(true), `${what}: Undo and Redo give the very same sources`);
    me.close();
  }
});

test('undone to nothing, the host has the very source it began with, and there is no step', async t => {
  for (const before of ['new', 'picked', 'not picked']) for (const way of ['Back', 'the key Escape', 'an end without a word']) {
    const start = before === 'new' ? walker() : withOne('idle', { picked: before === 'picked' }), what = `${way}, ${before}`, me = await open(t, start);
    me.color(YELLOW);
    await me.step(() => me.stroke([4, 3]));
    await me.step(() => me.press('undo'));
    assert.equal(me.now(), start);
    await me.tab(); await me.row('idle');
    if (before === 'new') await me.make('idle'); else await me.change(playId(1));
    me.color(RED);
    await me.step(() => me.stroke([0, 0]));
    await me.step(() => me.click('row:add'));
    await me.undoAll();
    assert.equal(me.last(), start, `${what}: during the visit`);
    assert.equal(me.now(), start, what);
    await WAYS[way](me);
    assert.equal(me.last(), start, `${what}: and afterwards`);
    if (way !== 'an end without a word') {
      assert.equal(me.now(), start);
      assert.ok(me.off('undo'), `${what}: nothing to undo`);
      assert.ok(!me.off('redo'), `${what}: what was undone on the companion before can still be done again`);
    }
    me.close();
  }
});

test('Undo and Redo from the keys go to the animation while it’s open, never to the companion behind it', async t => {
  const start = withOne('idle'), me = await open(t, start);
  me.color(YELLOW);
  const second = await me.step(() => me.stroke([4, 3]));
  await me.tab(); await me.row('idle'); await me.change(playId(1));
  const was = playIn(second, playId(1));
  me.color(RED);
  await me.step(() => me.stroke([0, 0]));
  const colored = playIn(me.last(), playId(1));
  for (let i = 0; i < 5; i++) { undo(me); await pause(); }
  assert.ok(alike(me.now(), second), 'five times Undo, and only the animation is as it was');
  redo(me); await pause();
  assert.deepEqual(playIn(me.now(), playId(1)), colored);
  assert.notDeepEqual(colored, was);
  await WAYS.Back(me);
  undo(me); await until(() => me.now() === second, 'the visit undone');
  undo(me); await until(() => me.now() === start, 'and the stroke before it');
});

test('what was undone in there and then left can’t come back as something else', async t => {
  const me = await open(t, walker());
  await me.tab();
  const id = await me.make('idle', 'still');
  me.color(RED);
  await me.step(() => me.stroke([0, 0]));
  await me.step(() => me.stroke([1, 0]));
  await me.step(() => me.press('undo'));
  await WAYS.Back(me);
  const kept = playIn(me.now(), id);
  assert.deepEqual([at(kept, 0, [0, 0]), at(kept, 0, [1, 0])], [RED, '.']);
  await me.row('idle'); await me.change(id);
  assert.deepEqual([me.off('undo'), me.off('redo')], [true, true], 'opened again it begins as it is');
  assert.deepEqual(playIn(me.now(), id), kept);
});

// ---------- what can't be kept ----------
const wipe = me => { const [w, h] = me.size(), all = Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => [r % 2 ? w - 1 - c : c, r])).flat(); me.click('tool:eraser'); if (me.find('tip:1')) me.click('tip:1'); me.stroke(...all); };
test('a picture with nothing left to see stays erased, whichever way somebody leaves', async t => {
  for (const way of ['Back', 'the key Escape', 'the window that closes', 'an end without a word', 'a page that is hidden']) for (const before of ['new', 'picked']) {
    const start = before === 'new' ? walker() : given(walker(), { play: flat('idle', [ROWS]), colors: walker().colors, follows: {} }), what = `${way}, ${before}`, me = await open(t, start);
    await me.tab(); await me.row('idle');
    let id = playId(1);
    if (before === 'new') id = await me.make('idle', 'still'); else await me.change(id);
    me.color(RED);
    await me.step(() => me.stroke([0, 0]));
    const good = me.last();
    assert.equal(at(playIn(good, id), 0, [0, 0]), RED);
    wipe(me);
    await until(() => me.says().includes(words('play.no.empty', { n: 1, at: '1' })), 'the words for it');
    const erased = me.now();
    assert.equal(squares(playIn(erased, id), 0).length, 0, what);
    assert.ok(alike(me.last(), erased) && isKept(erased), what);
    assert.ok(me.off('use'), 'it can’t be used like that');
    await WAYS[way](me);
    assert.deepEqual([playIn(me.last(), id), pickedIn(me.last())], [playIn(erased, id), before === 'picked' ? [id] : []], what);
    me.close();
  }
});

test('emptied and then colored again it’s kept as it is then', async t => {
  const me = await open(t, walker());
  await me.tab();
  const id = await me.make('idle', 'still');
  wipe(me);
  await until(() => me.says().includes('hardly anything to see'), 'the words for it');
  me.click('tool:pencil'); me.color(GREEN);
  await me.step(() => me.stroke([1, 1], [2, 1], [3, 1], [4, 1], [4, 2], [4, 3], [3, 3], [2, 3], [1, 3], [1, 2]));
  await WAYS.Back(me);
  const play = playIn(me.last(), id);
  assert.deepEqual([...new Set(squares(play, 0).map(where => at(play, 0, where)))], [GREEN]);
  assert.equal(squares(play, 0).length, 10);
});

// A companion whose files have room for about so many bytes more, full of animations that aren't played.
function nearlyFull(left, source = walker()) {
  const sizeOf = one => bytesIn(writeMade({ design: { id: playId(0), ...build(one, { name: 'Pebble' }).design }, source: one, built: true }));
  let next = source, n = 100;
  const add = arts => { next = { ...given(next, { play: flat('sleep', arts, { n: ++n }), colors: source.colors, follows: {} }), picks: source.picks }; };
  while (LIMITS.file - sizeOf(next) - left > 60000) add(Array(24).fill(Array(48).fill('B'.repeat(48))));
  for (const wide of [48, 8]) for (const high of [48, 4]) for (;;) {
    const spare = LIMITS.file - sizeOf(next) - left - 200, count = Math.min(24, Math.floor(spare / (high * (wide + 3) + 20)));
    if (count < 1 || next.plays.length > MOST.plays - 4) break;
    add(Array(count).fill(Array(high).fill('B'.repeat(wide))));
    if (count < 24) break;
  }
  assert.ok(Math.abs(LIMITS.file - sizeOf(next) - left) < 600, `nearly full: ${LIMITS.file - sizeOf(next)} left`);
  return next;
}
const isKept = source => { const text = writeDraft({ source, name: 'Pebble', was: null }), read = readDraft(text); return !read.problem && !read.locked && alike(read.source, source); };
test('no room in its files: the host is told, the bar says so, and nobody leaves before it’s smaller', async t => {
  const start = nearlyFull(1800);
  for (const way of ['Back', 'Use it', 'the key Escape']) {
    const me = await open(t, start);
    await me.tab();
    const id = await me.make('idle', 'still');
    me.color(RED);
    await me.step(() => me.stroke([0, 0]));
    let n = 1;
    while (!me.says().includes(words('own.file')) && n < 24) { await me.step(() => me.click('row:add')); n++; await pause(); }
    assert.ok(me.says().includes(words('own.file')), `it’s full with ${n} pictures, and says so`);
    assert.ok(n > 2);
    const large = me.last();
    assert.equal(playIn(large, id).pictures.length, n, 'the host is told all the same');
    assert.equal(hasRoom(large, 'Pebble', start), false);
    if (way === 'the key Escape') escape(me); else if (!me.off(way === 'Back' ? 'back' : 'use')) me.click(way === 'Back' ? 'back' : 'use');
    await pause(80);
    assert.ok(me.pictures(), `${way}: still on its pictures`);
    assert.ok(me.says().includes(words('own.file')), 'and why is still there');
    assert.ok(alike(me.now(), large));
    // Smaller, and there is a way out again.
    let last = me.last();
    for (let i = 0; i < 4; i++) last = await me.step(() => me.click('row:trash'));
    await until(() => !me.says().includes(words('own.file')), 'it fits');
    await WAYS[way](me);
    assert.deepEqual(playIn(me.last(), id), playIn(last, id), way);
    assert.equal(playIn(last, id).pictures.length, n - 4);
    assert.ok(isKept(me.last()));
    me.close();
  }
});

test('no room, and the window closes: what is there goes to the host, the last stroke too', async t => {
  const me = await open(t, nearlyFull(1800));
  await me.tab();
  const id = await me.make('idle', 'still');
  while (!me.says().includes(words('own.file'))) await me.step(() => me.click('row:add')).then(() => pause());
  const { length: many } = playIn(me.last(), id).pictures;
  me.color(RED); me.stroke([0, 0]);
  me.close();
  const play = playIn(me.last(), id);
  assert.equal(play.pictures.length, many);
  assert.equal(play.pictures.filter((_, i) => at(play, i, [0, 0]) === RED).length, 1);
});

test('room to keep but not to play: it’s kept and not picked, and its row says so', async t => {
  const start = nearlyFull(1800), me = await open(t, start);
  await me.tab();
  const id = await me.make('idle', 'still');
  for (let i = 0; i < 30 && hasRoom(pickPlay(me.last(), id), 'Pebble', start); i++) await me.step(() => me.click('row:add'));
  assert.ok(!me.says().includes(words('own.file')), 'there is room for it');
  const large = me.last();
  assert.equal(hasRoom(pickPlay(large, id), 'Pebble', start), false, 'but not twice');
  await WAYS['Use it'](me);
  assert.deepEqual([playIn(me.last(), id), pickedIn(me.last())], [playIn(large, id), []]);
  assert.ok(hasRoom(me.last(), 'Pebble', start));
  assert.ok([words('own.no.room'), words('fileFull')].some(text => me.says().includes(text)), `it says why: ${me.says()}`);
  me.click(`own:${id}`); await pause(60);
  assert.deepEqual(pickedIn(me.now()), [], 'a click on it can’t pick it either');
  assert.ok(playIn(me.now(), id));
});

// A companion that uses all but so many of the colors there can be.
const LETTERS = [...PAINT_LETTERS];
function colorful(left) {
  const colors = Object.fromEntries(LETTERS.slice(0, MOST.colors - left).map((ch, i) => [ch, `#${(0x102030 + i * 0x020305).toString(16)}`])), all = Object.keys(colors);
  return allNamed(drawing(Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => all[(r * 8 + c) % all.length]).join('')), { colors, kind: 'noLegs' }));
}
test('no letter left for one more color: what fitted before is kept, and it’s said', async t => {
  for (const way of ['Back', 'the key Escape', 'an end without a word', 'Use it']) {
    const start = colorful(2), me = await open(t, start);
    await me.tab();
    const id = await me.make('idle', 'still');
    const tried = [];
    for (const [i, color] of [RED, GREEN, YELLOW, VIOLET].entries()) {
      me.color(color); await pause(60);
      assert.equal(me.says().includes(words('play.tooMany')), i > 1, 'it’s said when no more fit');
      me.stroke([i, 0]); await pause(60);
      tried.push(at(playIn(me.last(), id), 0, [i, 0]) === color);
    }
    assert.deepEqual(tried, [true, true, false, false], 'two more fit');
    const good = playIn(me.last(), id);
    assert.equal(Object.keys(me.last().colors).length, MOST.colors);
    await WAYS[way](me);
    assert.deepEqual(playIn(me.last(), id), good, way);
    assert.deepEqual([bodyOf(me.last()), calledOtherwise(start, me.last())], [bodyOf(start), []]);
    me.close();
  }
});

// Nearly all colors taken, two animations there already, and eyes, arms and legs that aren't pixels of the drawing: in a picture
// each of those needs a color of its own.
const limbed = left => {
  const base = colorful(left + 2), used = Object.keys(base.colors), [one, two] = LETTERS.filter(ch => !used.includes(ch));
  return allNamed(cleanSource({ ...base, kind: 'legs', colors: { ...base.colors, [one]: RED, [two]: YELLOW }, plays: [flat('sleep', [Array(8).fill(one.repeat(4) + two.repeat(4))], { n: 1 }), flat('idle', [Array(8).fill(one.repeat(4) + used[3].repeat(4))], { n: 2 })],
    front: { ...base.front, legs: { how: 'added', cols: [1, 5], color: RED }, arms: { how: 'added', row: 3, color: YELLOW }, eyes: { how: 'added', style: 'pupil', at: [[1, 2], [5, 2]], color: '#1a1a1a' } } }));
};
// Begins one for now and then as the companion stands, up to the host having it or the bar saying why not.
const isTight = me => me.says().includes(words('own.colors'));
async function stands(t, start) {
  const me = await open(t, start);
  await me.tab(); me.click('own:make');
  await until(() => me.find('begin:still'), 'ways to begin'); me.click('begin:still');
  await me.laid();
  me.click('pace:quick');
  await until(() => me.pictures() && (me.told.length || isTight(me)), 'kept, or said why not'); await pause();
  return me;
}
const FEWER = {
  'taken back, everything is as it was': async (me, start) => { await me.undoAll(); me.click('back'); await me.home(); assert.equal(me.last() ?? start, start); },
  'with only the red its legs have it’s kept': async (me, start) => {
    wipe(me); me.click('tool:pencil'); me.color(RED);
    for (let r = 1; r < 6; r++) me.stroke(...[1, 2, 3, 4, 5].map(c => [c, r]));
    // The host can have the empty picture already.
    await until(() => { const third = playsOf(me.last() ?? {})[2]; return third && squares(third, 0).length === 25; }, 'the red squares to be kept');
    const good = playsOf(me.last());
    assert.ok(squares(good[2], 0).every(where => at(good[2], 0, where) === RED));
    assert.deepEqual(good.slice(0, 2), playsOf(start));
    assert.deepEqual(me.last().follows, start.follows);
    me.click('back'); await me.home();
    assert.deepEqual(playsOf(me.last()), good);
  },
};
for (const [what, then] of Object.entries(FEWER)) test(`too many colors from the first picture on: that’s said, nobody leaves unawares, and ${what}`, async t => {
  const wrong = [];
  let met = 0;
  for (const left of [0, 2, 4]) {
    const start = limbed(left), me = await stands(t, start);
    if (!isTight(me)) { assert.equal(playsOf(me.last()).length, 3, `${left} left`); me.close(); continue; }
    met++;
    assert.ok(alike(me.last() ?? start, start), `${left} left: the host has nothing half done`);
    for (const key of ['back', 'use']) if (!me.off(key)) {
      me.click(key); await pause(60);
      // (Back leads to its beginnings first, and from there nobody gets away either.)
      if (me.find('begin:stay')) { me.click(key); await pause(60); assert.ok(me.find('begin:stay'), `${left} left: ${key} waits at the beginnings, too`); me.click('begin:stay'); await pause(60); }
      assert.ok(me.pictures() && isTight(me), `${left} left: ${key} waits, and it still says why`);
    }
    await then(me, start).catch(e => wrong.push(`with ${left} left: ${e.message}`));
    me.close();
  }
  assert.ok(met, 'met at all');
  assert.deepEqual(wrong, [], `of ${met} that were too many at first`);
});

// ---------- on and off ----------
// Takes one off. Now and then a click on it does that; where only one can play, a click on the ready one that was on before.
const takeOff = (me, as, id) => me.step(() => me.click(as === 'idle' ? `own:${id}` : me.keys().find(key => key === `move:${as}:${movesOf(walker())[as]}`) ?? me.keys().find(key => key.startsWith(`move:${as}:`))), `${id} off`);
test('picked and taken off again: the companion does what it did before', async t => {
  const before = { 'by itself': {}, 'nothing now and then': { idle: [] }, 'one thing now and then': { idle: ['topple'] } };
  for (const as of ['walk', 'sleep', 'attack', 'fly', 'idle']) for (const [what, picks] of Object.entries(before)) {
    const base = { ...(as === 'fly' ? floater() : walker()), picks }, start = { ...withOne(as, { picked: false, source: base }), picks }, id = start.plays[0].id, me = await open(t, start);
    const usual = movesOf(start);
    await me.tab(); await me.row(as);
    await me.step(() => me.click(`own:${id}`));
    assert.deepEqual(pickedIn(me.last()), [id], `${as}, ${what}`);
    assert.notDeepEqual(movesOf(me.last()), usual, 'the companion does something else then');
    if (as === 'idle') assert.deepEqual(movesOf(me.last()).idle, usual.idle, `${what}: it joins what is there`);
    assert.ok(me.find(`moment:${as}`).textContent.includes('Animation 1'), `the row says what is on: ${me.find(`moment:${as}`).textContent}`);
    await takeOff(me, as, id);
    assert.deepEqual([pickedIn(me.last()), movesOf(me.last())], [[], usual], `${as}, ${what}: off again`);
    assert.equal(playsOf(me.last()).length, 1, 'it’s still there');
    me.close();
  }
});

test('of two for one moment the one that is picked takes the other one’s place; now and then both are on', async t => {
  for (const as of ['walk', 'sleep', 'attack', 'idle']) {
    const two = given(withOne(as), animated(withOne(as), as, 2)), start = { ...two, picks: {} }, [first, second] = [1, 2].map(playId), me = await open(t, start);
    await me.tab(); await me.row(as);
    await me.step(() => me.click(`own:${first}`));
    await me.step(() => me.click(`own:${second}`));
    assert.deepEqual(pickedIn(me.last()), as === 'idle' ? [first, second] : [second], as);
    await takeOff(me, as, second);
    assert.deepEqual(pickedIn(me.last()), as === 'idle' ? [first] : [], as);
    if (as !== 'idle') assert.deepEqual(movesOf(me.last()), movesOf(start), `${as}: by itself again`);
    me.close();
  }
});

test('somebody who takes everything off now and then has nothing there, also with one of their own that stays in the list', async t => {
  const start = withOne('idle', { picked: false }), id = playId(1), me = await open(t, start);
  await me.tab(); await me.row('idle');
  const itself = movesOf(start).idle ?? [];
  assert.ok(itself.length > 1);
  await me.step(() => me.click(`own:${id}`));
  for (const name of itself) await me.step(() => me.click(`move:idle:${name}`));
  assert.deepEqual([pickedIn(me.last()), movesOf(me.last()).idle], [[id], []], 'only their own');
  await me.step(() => me.click(`own:${id}`));
  assert.deepEqual(movesOf(me.last()).idle ?? [], [], 'nothing, as they took everything off');
  await me.step(() => me.press('undo'));
  await me.step(() => me.click(`own:delete:${id}`));
  assert.deepEqual(movesOf(me.last()).idle ?? [], itself, 'deleted, it was not taken off: what it does by itself is back');
});

const TWELVE = Object.keys(MADE_MOVES).filter(name => MADE_MOVES[name].as.includes('idle')).slice(0, MOST.idle);
test('twelve now and then: one more is kept, isn’t picked, and the row says why', async t => {
  assert.equal(TWELVE.length, 12);
  const start = walker({ picks: { idle: TWELVE } }), me = await open(t, start);
  await me.tab();
  const id = await me.make('idle', 'still');
  me.color(RED); me.stroke([0, 0]);
  await WAYS['Use it'](me);
  assert.deepEqual([at(playIn(me.last(), id), 0, [0, 0]), me.last().picks], [RED, start.picks]);
  await pause();
  assert.ok(me.says().includes(words('twelve')), `it says why: ${me.says()}`);
  me.click(`own:${id}`); await pause(60);
  assert.deepEqual(me.now().picks, start.picks, 'a click doesn’t throw another one out');
  assert.ok(me.says().includes(words('twelve')));
  // One less, and it joins.
  await me.step(() => me.click(`move:idle:${TWELVE[0]}`));
  await me.step(() => me.click(`own:${id}`));
  assert.deepEqual(me.last().picks.idle, [...TWELVE.slice(1), id]);
  // Changed while it's one of the twelve, it stays one.
  await me.change(id);
  me.color(GREEN); me.stroke([1, 0]);
  await WAYS['Use it'](me);
  assert.deepEqual(me.last().picks.idle, [...TWELVE.slice(1), id]);
});

test('for another moment than before: it plays there if it was on, and is nowhere else', async t => {
  for (const way of ['Use it', 'Back', 'an end without a word']) for (const picked of [true, false]) for (const [from, to] of [['idle', 'sleep'], ['sleep', 'idle'], ['attack', 'idle']]) {
    const start = withOne(from, { picked }), id = playId(1), what = `${from} to ${to}, ${way}, ${picked ? 'on' : 'off'}`, me = await open(t, start);
    await me.tab(); await me.row(from); await me.change(id);
    me.click('when:change');
    if (me.off(`when:${to}`)) throw new Error(`${what}: that can’t be chosen`);
    await me.step(() => me.click(`when:${to}`));
    await WAYS[way](me);
    const last = me.last(), on = way === 'Use it' || picked;
    assert.equal(playIn(last, id).as, to, what);
    assert.deepEqual(pickedIn(last), on ? [id] : [], what);
    assert.ok(![last.picks[from]].flat().includes(id), `${what}: not at the moment before`);
    assert.deepEqual(movesOf(last)[from], movesOf(walker())[from], `${what}: there it does what it does by itself`);
    if (way !== 'an end without a word') assert.equal(me.page.focus(), `own:${id}`, `${what}: in its new row`);
    me.close();
  }
});

// ---------- the list ----------
test('Delete is one step, also of one that is on, and Undo has it back with all it had', async t => {
  for (const as of ['walk', 'idle']) for (const picked of [true, false]) {
    const both = given(withOne(as, { n: 2 }), animated(withOne(as, { n: 2 }), as, 1)), start = picked ? both : { ...both, picks: {} }, id = playId(1), me = await open(t, start);
    await me.tab(); await me.row(as);
    await me.step(() => me.click(`own:delete:${id}`));
    const last = me.last(), rest = playIn(start, playId(2));
    assert.deepEqual([playsOf(last), pickedIn(last)], [[rest], picked && as === 'idle' ? [playId(2)] : []]);
    const needed = new Set([...lettersOf(last.plays[0]), ...ROWS.join('').replaceAll('.', '')]);
    assert.deepEqual(Object.keys(last.colors).filter(ch => !needed.has(ch)), [], 'the colors only it had are gone');
    assert.deepEqual([bodyOf(last), calledOtherwise(start, last)], [bodyOf(start), []]);
    assert.ok(me.page.focus() && me.find(me.page.focus()), 'the keyboard is still somewhere');
    await me.step(() => me.press('undo'));
    assert.equal(me.now(), start, 'the very same');
    assert.equal(me.off('undo'), true, 'it was one step');
    await until(() => me.find(`own:change:${id}`), 'its line');
    await me.step(() => me.press('redo'));
    assert.equal(me.now(), last);
    me.close();
  }
});

test('as many as there can be: each way in says so before anybody begins, and changing one goes on', async t => {
  let start = walker();
  for (let n = 1; n <= MOST.plays; n++) start = { ...given(start, { play: flat('sleep', [ROWS], { n }), colors: start.colors, follows: {} }), picks: {} };
  const me = await open(t, start);
  await me.tab(); await me.row('sleep');
  for (const key of ['own:make', 'own:make:sleep']) {
    assert.ok(me.off(key), `${key} can’t be pressed`);
    me.click(key); await pause(40);
    assert.ok(!me.making(), 'and nothing opens');
  }
  assert.ok(me.says().includes(words('own.most', { n: MOST.plays })));
  await me.change(playId(1));
  me.color(RED); me.stroke([0, 0]);
  await WAYS['Use it'](me);
  assert.deepEqual([at(playIn(me.last(), playId(1)), 0, [0, 0]), me.last().plays.length], [RED, MOST.plays]);
  await me.step(() => me.click(`own:delete:${playId(2)}`));
  await until(() => !me.off('own:make') && !me.off('own:make:sleep'), 'one less, and there is room for another');
  assert.ok(!me.says().includes(words('own.most', { n: MOST.plays })));
});

test('names: each new one has its own, and one somebody types is there however they leave', async t => {
  const me = await open(t, walker());
  await me.tab();
  const names = () => playsOf(me.now()).map(({ name }) => name), ids = [];
  for (let i = 0; i < 3; i++) { ids.push(await me.make(['walk', 'idle', 'sleep'][i])); await WAYS.Back(me); }
  assert.deepEqual(names(), [1, 2, 3].map(n => words('own.name', { n })));
  await me.row('walk'); await me.step(() => me.click(`own:delete:${ids[0]}`));
  await me.make('attack'); await WAYS.Back(me);
  assert.equal(new Set(names()).size, 3, `all different: ${names()}`);
  for (const [way, text, wanted] of [['Back', 'Waves', 'Waves'], ['Use it', '  Jumps high ', null], ['an end without a word', 'A name that is much longer than there is room for', null]]) {
    await me.row('idle'); await me.change(ids[1]);
    me.find('name').focus(); type(me.find('name'), text);       // (and no Enter)
    await WAYS[way](me);
    const { name } = playIn(me.last(), ids[1]);
    if (wanted) assert.equal(name, wanted);
    assert.ok(name.length <= 24 && text.replace(/\s+/g, ' ').trim().startsWith(name.trim()) && name.length >= 5, `${JSON.stringify(text)} became ${JSON.stringify(name)}`);
  }
});

test('while there is nothing to animate the button says why', async t => {
  for (const start of [emptySource('legs', 12, 12), null]) {
    const me = await open(t, start, { name: 'Pebble' });
    if (!start) { me.click('start:empty'); await until(() => me.find('grid'), 'the grid'); }
    await me.tab(); await pause(60);
    assert.ok(me.off('own:make'));
    const { title, textContent } = me.find('own:make'), near = `${title} ${me.find('own:make').getAttribute('title')} ${textContent} ${me.find('own:make').parentNode.textContent}`.replaceAll(words('own.make'), '').replace(/null|undefined/g, '').trim();
    assert.ok(near.length > 10, 'with words for it');
    me.click('own:make'); await pause(40);
    assert.ok(!me.making());
    me.close();
  }
});

test('with the keyboard: from an animation to Change and Delete, each with its name, and to the button for a new one', async t => {
  const both = given(withOne('idle'), animated(withOne('idle'), 'idle', 2)), me = await open(t, both);
  await me.tab(); await me.row('idle');
  for (const n of [1, 2]) {
    const id = playId(n);
    for (const key of [`own:change:${id}`, `own:delete:${id}`]) {
      assert.ok(me.find(key).getAttribute('aria-label').includes(`Animation ${n}`), 'a screen reader says whose it is');
      let there = false;
      for (const arrow of ['ArrowRight', 'ArrowDown']) {
        me.find(`own:${id}`).focus(); await pause();
        there ||= me.find(key).tabIndex >= 0;
        for (let i = 0; i < 6 && !there; i++) { press(on(), arrow); there = me.page.focus() === key; }
      }
      assert.ok(there, `${key} can be reached`);
    }
    assert.ok(me.find(`own:${id}`).textContent.includes(`Animation ${n}`));
  }
  assert.ok(me.find('own:make').tabIndex >= 0);
  me.find(`own:change:${playId(2)}`).focus(); press(on(), 'Enter');
  await until(me.pictures, 'its pictures');
  assert.equal(me.page.focus(), 'grid');
  press(on(), 'Escape'); await me.home();
  assert.equal(me.page.focus(), `own:${playId(2)}`);
});

test('what was copied on the companion can be put into a picture', async t => {
  const me = await open(t, walker()), reds = id => squares(playIn(me.now(), id), 0).filter(where => at(playIn(me.now(), id), 0, where) === RED).length;
  me.color(RED); await me.step(() => me.stroke([4, 1], [5, 1]));
  me.click('tool:select'); me.pointer('down', [4, 1]); me.pointer('move', [5, 1]); me.pointer('up', [5, 1]);
  press(me.find('grid'), 'c', { metaKey: true });
  await me.step(() => me.press('undo'));                       // (so that no red is left but the copied one)
  await me.tab();
  const id = await me.make('idle', 'still');
  assert.equal(reds(id), 0);
  me.find('grid').focus(); press(on(), 'v', { metaKey: true }); await pause();
  assert.equal(reds(id), 2);
  await WAYS.Back(me);
  assert.equal(reds(id), 2, 'and it stays');
});

// ---------- on the way in, and behind it ----------
test('what is open on the companion is finished before one opens: a stroke, a name, a floating selection', async t => {
  const opens = {
    'a stroke': me => { me.color(RED); me.pointer('down', [4, 3]); me.pointer('move', [5, 3]); return () => seen(me.now(), me.now().front.art)[3].split(' ').slice(4, 6); },
    'a name': me => { me.find('name').focus(); type(me.find('name'), 'Marble'); return () => [me.told.at(-1).name, me.editor.now().name]; },
    'a selection': me => { me.click('tool:select'); me.pointer('down', [1, 1]); me.pointer('move', [3, 3]); me.pointer('up', [3, 3]); me.pointer('down', [2, 2]); me.pointer('move', [2, 1]); me.pointer('up', [2, 1]); return () => [seen(me.now(), me.now().front.art)[1].split(' ')[2]]; },
  }, wanted = { 'a stroke': [RED, RED], 'a name': ['Marble', 'Marble'], 'a selection': ['#1b2a40'] };
  for (const [what, does] of Object.entries(opens)) for (const id of ['own:make', `own:change:${playId(1)}`]) {
    const me = await open(t, withOne('sleep'));
    await me.tab(); await me.row('sleep');
    const says = does(me);
    me.click(id); await until(() => me.making(), 'the screen');
    assert.deepEqual(says(), wanted[what], what);
    if (id === 'own:make') { await until(() => me.find('begin:still'), 'ways to begin'); me.click('begin:still'); await me.laid(); await me.changePace(); } else { await me.laid(); me.color(GREEN); await me.step(() => me.stroke([0, 0])); }
    assert.deepEqual(says(), wanted[what], `${what}, with the animation`);
    await WAYS.Back(me);
    assert.deepEqual(says(), wanted[what], `${what}, afterwards`);
    await me.step(() => me.press('undo'));
    assert.deepEqual(says(), wanted[what], `${what}: the visit was a step after it`);
    me.close();
  }
});

test('the companion’s editor is as it was when somebody comes back, and heard nothing meanwhile', async t => {
  const me = await open(t, withOne('idle', { source: sided() })), looks = () => me.keys().filter(key => !/^(undo|redo)$/.test(key)).map(key => [key, ...['aria-pressed', 'aria-selected', 'aria-expanded', 'aria-checked'].map(what => me.find(key).getAttribute(what)), me.find(key).classList.contains('on')].join());
  await me.tab(); await me.row('idle');
  me.click('view:side'); me.click('color:#8a5cd6'); me.click('tip:2'); me.click('tool:eraser'); await pause(60);
  const before = looks(), preview = me.place.querySelectorAll('iframe')[0];
  assert.ok(preview);
  me.click(`own:change:${playId(1)}`); await until(me.pictures, 'its pictures'); await me.laid();
  assert.equal(preview.isConnected, true, 'its preview stays on the page');
  me.click('tool:fill'); me.click('color:#e5484d');
  for (const key of ['e', 'b', 'm', 's', '1', 'Delete', 'ArrowLeft']) press(on(), key);
  await pause();
  await me.undoAll();
  await WAYS.Back(me); await pause(60);
  assert.deepEqual(looks(), before);
  assert.equal(me.place.querySelectorAll('iframe').filter(el => el.isConnected).length, 1);
  assert.equal(me.place.querySelectorAll('iframe')[0], preview);
  assert.equal(me.place.querySelectorAll('.companion-editor').length, 1, 'nothing of the other screen is left');
});

test('“Use it” of the companion on its way: nothing opens until it’s through, and it says why', async t => {
  let over = null;
  const start = withOne('idle'), me = await open(t, start, { uses: () => new Promise(done => { over = done; }) }), ways = ['own:make', 'own:make:idle', `own:change:${playId(1)}`];
  await me.tab(); await me.row('idle');
  await until(() => !me.off('use'), '“Use it” can be pressed');
  me.click('use');
  for (const key of ways) { me.click(key); assert.ok(!me.making(), `${key} in the same moment opens nothing`); }
  await until(() => over, 'it’s handed over');
  for (const key of ways) {
    assert.ok(me.off(key), `${key} is closed`);
    assert.ok((me.find(key).title || me.find(key).getAttribute('title') || me.says()).length > 5);
    me.click(key); await pause();
    assert.ok(!me.making(), key);
  }
  assert.equal(me.used[0].source, start);
  over(); await me.editor.using();
  await until(() => ways.every(key => !me.off(key)), 'the ways in are open again');
  await me.change(playId(1));
});

test('“Use it” of an animation: using() is there from the press on, and the companion’s own is never pressed by it', async t => {
  const me = await open(t, walker());
  await me.tab();
  const id = await me.make('sleep');
  me.color(RED); me.stroke([0, 0]);
  await until(() => !me.off('use'), '“Use it” can be pressed');
  assert.equal(me.editor.using(), null);
  me.click('use');
  const under = me.editor.using();
  assert.ok(under, 'whoever closes the window can wait for it');
  await under;
  me.close();
  assert.deepEqual([pickedIn(me.last()), at(playIn(me.last(), id), 0, [0, 0]), me.used.length], [[id], RED, 0]);
});

test('“Use it” of an animation, and everything ends in that moment: nothing is lost', async t => {
  const me = await open(t, walker());
  await me.tab();
  const id = await me.make('sleep');
  me.color(RED); me.stroke([0, 0]);
  await until(() => !me.off('use'), '“Use it” can be pressed');
  me.click('use'); me.close();
  const last = me.last(), many = me.told.length;
  assert.equal(at(playIn(last, id), 0, [0, 0]), RED);
  await pause(120);
  assert.equal(me.told.length, many, 'and nothing is told after the end');
});

test('“Use it” of an animation, and somebody goes on coloring in the same moment: that stroke isn’t lost', async t => {
  const me = await open(t, walker());
  await me.tab();
  const id = await me.make('sleep', 'still');
  me.color(RED); await me.step(() => me.stroke([0, 0]));
  await until(() => !me.off('use'), '“Use it” can be pressed');
  me.click('use');
  const goesOn = me.pictures();
  if (goesOn) me.stroke([1, 0]);
  await me.home(); await pause(60);
  const play = playIn(me.last(), id);
  assert.deepEqual([at(play, 0, [0, 0]), pickedIn(me.last())], [RED, [id]]);
  if (goesOn) assert.equal(at(play, 0, [1, 0]), RED, 'the one after the press');
  assert.ok(alike(me.now(), me.last()));
});

test('the window closes on the first question: nothing was begun, and nothing is made up', async t => {
  for (const start of [walker(), withOne('idle')]) {
    const me = await open(t, start);
    await me.tab(); me.click('own:make'); await until(() => me.find('begin:still'), 'its first question');
    assert.equal(me.now(), start);
    me.close(); await pause();
    assert.ok(me.told.every(one => one.source === start));
  }
});

test('a ready shape nobody has changed yet, and an animation for it: from then on there is something to keep', async t => {
  for (const way of ['Back', 'an end without a word']) {
    const me = await open(t, null, { name: '' });
    me.click('start:templates');
    const shapes = () => me.keys().filter(key => key.startsWith('start:shape:'));
    await until(() => shapes().length, 'shapes');
    const [shape] = shapes();
    me.click(shape); await until(() => me.find('grid'), 'the grid');
    const { length: before } = me.told, body = me.now();
    await me.tab(); await until(() => !me.off('own:make'), 'the way to one of its own');
    const id = await me.make('idle', 'still');
    me.color(RED); me.stroke([0, 0]);
    await WAYS[way](me);
    assert.ok(me.told.length > before);
    assert.equal(at(playIn(me.last(), id), 0, [0, 0]), RED);
    assert.deepEqual([bodyOf(me.last()), calledOtherwise(body, me.last())], [bodyOf(body), []]);
    if (way === 'Back') { await me.step(() => me.press('undo')); assert.equal(me.now(), body, 'and one Undo leads back to the shape'); }
    me.close();
  }
});

test('the host can’t keep it: that’s said where somebody is, and once it can, everything is there', async t => {
  let full = false;
  const me = await open(t, walker(), { keeps: async () => { if (full) throw new Error('The disk is full.'); return true; } });
  await me.tab();
  const id = await me.make('idle', 'still');
  await until(() => me.says().includes(words('kept')), '“Draft kept”');
  full = true; me.color(RED);
  await me.step(() => me.stroke([0, 0]));
  await until(() => me.says().includes('The disk is full.'), 'the words of the host');
  assert.ok(!me.says().includes(words('kept')), 'and not “Draft kept”');
  me.editor.kept(true); await pause();
  assert.ok(me.says().includes(words('kept')) && !me.says().includes('The disk is full.'), 'a later try of the host reaches the screen that is open');
  await me.step(() => me.stroke([1, 0]));
  await until(() => me.says().includes('The disk is full.'), 'the words again');
  assert.ok(me.pictures());
  await WAYS.Back(me); await pause(60);
  assert.ok(me.says().includes('The disk is full.') && !me.says().includes(words('kept')), 'on the companion it’s said, too');
  full = false;
  me.color(YELLOW);
  await me.step(() => me.stroke([4, 3]));
  await until(() => me.says().includes(words('kept')), '“Draft kept”');
  assert.deepEqual([[0, 0], [1, 0]].map(where => at(playIn(me.last(), id), 0, where)), [RED, RED]);
});

test('a visit undone to its beginning tells the host once that the companion is back as it was', async t => {
  let answers = [], me = await open(t, walker(), { keeps: () => { const one = Promise.withResolvers(); answers.push(one); return one.promise; } });
  const start = me.now();
  await me.tab();
  await me.make('idle', 'still');
  await me.undoAll();
  const n = me.told.length;
  me.click('back'); await me.home();
  assert.equal(me.told.length, n);
  assert.equal(me.last(), start);
  assert.ok(!me.says().includes(words('kept')), 'nothing is known yet');
  answers.forEach(one => one.resolve(null));
});

// ---------- one whose moment is gone ----------
test('its legs are taken away: the walk is still there, says why it isn’t played, and is back with the legs', async t => {
  for (const [as, start, other, back, why] of [['walk', withOne('walk'), 'kind:floats', 'kind:legs', 'own.no.walk'], ['fly', withOne('fly'), 'kind:legs', 'kind:floats', 'own.no.fly']]) {
    const id = playId(1), me = await open(t, start), was = playIn(start, id), usual = movesOf(start);
    me.click('tab:body'); await until(() => me.find(other), 'the kinds of body');
    await me.step(() => me.click(other));
    assert.deepEqual([playIn(me.last(), id), me.last().picks[as]], [was, id], 'nothing is lost');
    await me.tab(); await pause(60);
    assert.ok(me.find(`own:change:${id}`) && me.find(`own:delete:${id}`), 'it can be changed and deleted');
    assert.equal(me.find(`own:${id}`), null, 'and not be picked');
    assert.ok(me.says().includes(words(why)), `with the reason: ${me.says()}`);
    // Looked at there, and left as it is.
    await me.change(id);
    assert.ok(me.find(`when:${as}`) === null || me.find(`when:${as}`).getAttribute('aria-pressed') !== 'true');
    await WAYS.Back(me);
    assert.deepEqual([playIn(me.now(), id), me.now().picks[as]], [was, id], `${as}: it waits as before`);
    assert.equal(me.page.focus(), `own:change:${id}`, 'the keyboard is on it');
    // Deleted, and back.
    const kept = me.now();
    await me.step(() => me.click(`own:delete:${id}`));
    assert.deepEqual([playsOf(me.last()), [me.last().picks[as] ?? null].flat()], [[], [null]]);
    await me.step(() => me.press('undo'));
    assert.equal(me.now(), kept);
    // The body it was made for is back.
    me.click('tab:body'); await until(() => me.find(back), 'the kinds of body');
    await me.step(() => me.click(back));
    assert.deepEqual([playIn(me.last(), id), pickedIn(me.last())], [was, [id]]);
    assert.deepEqual(movesOf(me.last()), usual, `${as}: it plays again`);
    await me.tab(); await me.row(as);
    assert.ok(me.find(`own:${id}`) && !me.says().includes(words(why)));
    me.close();
  }
});

test('one whose moment is gone gets another: each can be reached with the keyboard', async t => {
  const id = playId(1), me = await open(t, withOne('walk'));
  me.click('tab:body'); await until(() => me.find('kind:floats'), 'the kinds of body');
  await me.step(() => me.click('kind:floats'));
  await me.tab(); await me.change(id);
  const moments = () => me.keys().filter(key => key.startsWith('when:') && key !== 'when:change');
  assert.ok(moments().length >= 3);
  assert.ok(moments().some(key => me.find(key).tabIndex >= 0), 'the Tab key comes to them');
  const reached = new Set();
  me.find(moments().find(key => me.find(key).tabIndex >= 0)).focus();
  // (Going along them chooses, as everywhere: what can't be chosen for these pictures is passed or says why.)
  for (let i = moments().length; i > 0; i--) { reached.add(me.page.focus()); press(on(), 'ArrowRight'); await pause(); }
  assert.deepEqual(moments().filter(key => !reached.has(key) && !me.off(key)), [], `the arrows reach all of them, not only ${[...reached]}`);
  me.color(RED); me.stroke([0, 0]);
  await me.step(() => me.click('when:idle'));
  await WAYS['Use it'](me);
  const play = playIn(me.last(), id);
  assert.deepEqual([play.as, at(play, 0, [0, 0]), pickedIn(me.last()), me.last().picks.walk ?? null], ['idle', RED, [id], null], 'with what was colored before that');
});

// What makes an animation wait: its companion's kind of body, or a drawing its pictures are too big for.
const small = () => drawing(['........', '........', '........', '..BBBB..', '..BKKB..', '..BBBB..', '..D..D..', '..D..D..'], { kind: 'legs', eyes: marked([3, 4, 3, 4], [4, 4, 4, 4]), legs: marked([2, 6, 2, 7], [5, 6, 5, 7]) });
const WAITS = {
  'it has no legs any more': ['walk', () => cleanSource({ ...withOne('walk'), kind: 'floats', height: 3 }), 'own.no.walk'],
  'it doesn’t float any more': ['fly', () => cleanSource({ ...withOne('fly'), kind: 'legs' }), 'own.no.fly'],
  'it’s much smaller now': ['walk', () => ({ ...withOne('walk'), front: small().front }), 'own.no.size'],
};
for (const [what, [as, make, why]] of Object.entries(WAITS)) test(`${what}, and somebody colors the animation that waits: the stroke isn’t lost`, async t => {
  const id = playId(1), lost = [];
  for (const way of ['Back', 'the key Escape', 'the window that closes', 'an end without a word', 'a page that is hidden']) {
    const start = make(), me = await open(t, start);
    await me.tab(); await me.row(as);
    assert.ok(me.says().includes(words(why)), `it says why it isn’t played: ${me.says().split('\n').slice(-30).join(' | ')}`);
    await me.change(id);
    me.color(RED); me.stroke([0, 0]); await pause(60);
    assert.ok(!me.says().includes(words('notKept')), 'and the bar doesn’t say that it isn’t kept');
    // (Not letting anybody leave before it can be kept would do as well, as when there is no room.)
    if (way === 'Back') me.click('back'); else if (way === 'the key Escape') { me.find('grid').focus(); escape(me); } else await WAYS[way](me);
    await pause(60);
    const stays = ['Back', 'the key Escape'].includes(way), held = stays && me.pictures(), last = me.last() ?? start;
    if (!held && at(playIn(last, id), 0, [0, 0]) !== RED) lost.push(`${way}${stays && me.says().includes(words('kept')) ? ', and the bar says “Draft kept”' : ''}`);
    me.close();
  }
  assert.deepEqual(lost, [], 'gone after');
});

// ---------- in the menu, with the drafts on a disk ----------
const ID = 'my-000000000001';
// A disk with this drawing on it, still being worked on.
function diskWith(source) {
  const app = keptApp();
  app.drafts.files.set(ID, writeDraft({ source, name: 'Pebble', was: null }));
  const read = text => { const it = readDraft(text); assert.ok(!it.problem && !it.locked, 'a file that can be read, all of it'); return it.source; };
  return { app, drafts: () => new Map([...app.drafts.files].map(([id, text]) => [id, read(text)])), draft: (id = ID) => (app.drafts.files.has(id) ? read(app.drafts.files.get(id)) : null),
    made: (id = ID) => (app.made.files.has(id) ? readMade(app.made.files.get(id), { id, source: true }) : null) };
}
// A window of the app with the menu's part for coloring in it, and somebody who has the drawing open.
async function windowOf(t, disk, page = openPage(), id = ID) {
  const window = await disk.app.open(), place = document.createElement('div'), told = [], visits = [];
  page.body.append(place);
  const undo = createUndo({ container: place, redraw() {} });
  const menu = createDrawingMenu({ drafts: window.drafts, made: window.made, runtime: window.runtime, undo, check: checkDesign, build, redraw() {}, focus() {}, show() {}, settled: async () => {}, tellScreen() {}, deletedChanged() {}, isOurs: () => true,
    opened: el => place.append(el), closed: el => el.remove(),
    open(root, options) { const editor = createEditor(root, { ...options, onChange(source, name) { told.push({ source, name }); return options.onChange(source, name); } }); visits.push(editor); return editor; } });
  t.after(() => { menu.destroy(); undo.destroy(); });
  await menu.openDraft(id);
  const me = personAt(page, place, visits.at(-1), told);
  await me.laid();
  return Object.assign(me, { menu, window, async kept() { await until(() => me.says().includes(words('kept')), '“Draft kept”'); } });
}
const inside = async (me, id, as = 'idle') => { await me.tab(); if (id) { await me.row(as); await me.change(id); return id; } return me.make(as, 'still'); };

test('in the menu, while its pictures are open: another page, the window that closes, a hidden page, a reload; all is on the disk', async t => {
  const ends = {
    'another page': async me => { me.menu.leave(); await me.window.drafts.flush(); },
    'the window that closes': async me => { await me.menu.finish(); },
    'Use it, and the window closes at once': async me => { await until(() => !me.off('use'), '“Use it” can be pressed'); me.click('use'); await me.menu.finish(); },
    'a page that is hidden': async me => { hide(); await me.window.drafts.flush(); },
    'a reload once the draft is kept': async (me, disk, there) => { await until(() => there(), 'the stroke on the disk'); },
  };
  for (const [way, end] of Object.entries(ends)) for (const before of ['new', 'picked']) {
    const what = `${way}, ${before}`, disk = diskWith(before === 'new' ? walker() : withOne('idle')), me = await windowOf(t, disk);
    const id = await inside(me, before === 'new' ? null : playId(1));
    if (before === 'new') await me.kept();
    me.color(RED); me.stroke([0, 0], [1, 0]);
    const there = () => { const play = disk.draft() && playIn(disk.draft(), id); return play && at(play, 0, [0, 0]) === RED && at(play, 0, [1, 0]) === RED; };
    await end(me, disk, there);
    assert.ok(there(), `${what}: the stroke is on the disk`);
    const on = before === 'picked' || way.startsWith('Use it') ? [id] : [];
    assert.deepEqual(pickedIn(disk.draft()), on, `${what}: picked`);
    // The app starts anew, and somebody goes on with it.
    disk.app.restart();
    const again = await windowOf(t, disk);
    await again.tab(); await again.row('idle');
    assert.ok(again.find(`own:${id}`), `${what}: it’s in its list`);
    await again.change(id);
    assert.deepEqual([at(playIn(again.now(), id), 0, [0, 0]), pickedIn(again.now())], [RED, on], what);
    again.color(GREEN); again.stroke(onPaper([2, 0], sizeOf(playIn(again.now(), id)), again.size()));
    await WAYS.Back(again);
    again.menu.leave(); await again.window.drafts.flush();
    assert.deepEqual([[0, 0], [2, 0]].map(where => at(playIn(disk.draft(), id), 0, where)), [RED, GREEN], `${what}: and goes on`);
    assert.deepEqual([...disk.drafts().keys()], [ID], 'and it’s one drawing still');
    disk.app.restart();
  }
});

test('from the first stroke to a companion that plays it: “Use it” twice', async t => {
  const disk = diskWith(walker()), me = await windowOf(t, disk), id = await inside(me);
  me.color(RED); me.stroke([0, 0]);
  await WAYS['Use it'](me);
  await until(() => !me.off('use'), '“Use it” of the companion');
  me.click('use');
  await until(() => disk.made(), 'the companion’s file');
  const { design, source, problem } = disk.made();
  assert.equal(problem, undefined);
  assert.deepEqual([at(playIn(source, id), 0, [0, 0]), pickedIn(source), design.plays.map(one => one.id)], [RED, [id], [id]]);
});

test('two windows with the same drawing, an animation open in each: both are on the disk afterwards', async t => {
  for (const ways of [['Back', 'Back'], ['Use it', 'Back'], ['the key Escape', 'Use it'], ['an end', 'an end']]) for (const before of ['new', 'one that was there']) {
    const disk = diskWith(before === 'new' ? walker() : withOne('idle')), page = openPage(), one = await windowOf(t, disk, page), two = await windowOf(t, disk, page), what = `${ways}, ${before}`;
    const ids = [];
    for (const me of [one, two]) ids.push(await inside(me, before === 'new' ? null : playId(1)));
    for (const [me, color] of [[one, RED], [two, GREEN], [one, YELLOW], [two, VIOLET]]) { me.color(color); await me.step(() => me.stroke([color === RED || color === GREEN ? 0 : 1, 0])); await pause(); }
    for (const [i, me] of [one, two].entries()) {
      assert.ok(me.pictures(), `${what}: nobody is thrown out of it`);
      if (ways[i] === 'an end') await me.menu.finish(); else { me.find('grid').focus(); await WAYS[ways[i]](me); me.menu.leave(); }
      await me.window.drafts.flush();
    }
    const plays = [...disk.drafts().values()].flatMap(playsOf), has = (id, ...colors) => plays.some(play => play.id === id && colors.every((color, c) => at(play, 0, [c, 0]) === color));
    assert.ok(has(ids[0], RED, YELLOW), `${what}: the first one’s`);
    assert.ok(has(ids[1], GREEN, VIOLET), `${what}: the second one’s`);
    disk.app.restart();
  }
});

test('another window uses the companion while an animation is open here: what is colored after that is kept too', async t => {
  const disk = diskWith(withOne('idle')), page = openPage(), here = await windowOf(t, disk, page), there = await windowOf(t, disk, page), id = await inside(here, playId(1));
  here.color(RED); await here.step(() => here.stroke([0, 0])); await here.window.drafts.flush();
  await until(() => !there.off('use'), '“Use it” there');
  there.click('use');
  await until(() => [...disk.app.made.files.keys()].length === 1, 'a companion'); await pause(60);
  assert.ok(here.pictures(), 'its pictures stay open');
  here.color(GREEN); await here.step(() => here.stroke([1, 0]));
  await WAYS['Use it'](here);
  await here.menu.finish();
  const found = [...disk.drafts().values()].map(source => playIn(source, id)).filter(play => play && at(play, 0, [0, 0]) === RED && at(play, 0, [1, 0]) === GREEN);
  assert.equal(found.length, 1);
  assert.ok(playIn(disk.made([...disk.app.made.files.keys()][0]).source, id), 'and the companion has its own');
});

// ---------- anything, one after the other ----------
// One with arms, a side of its own and a skin.
const clothed = () => { const source = allNamed(crowded(14, 14, 'BPG')); return addSkin(source, coloredFor(source, 1)); };
// What must be there after each step, kept beside it in a list of one's own: the animations, square by square, which are on, and
// the steps of Undo, of the companion and of the visit. WAY_RUNS=200 WAY_SEED=7 node --test tools/plays-way-outside.test.mjs
const RUNS = Number(process.env.WAY_RUNS ?? 14), SEED = Number(process.env.WAY_SEED ?? 0), STEPS = 45;
test(`whatever somebody does one after the other, the host has just what is on the screen (${RUNS} times, from ${SEED})`, async t => {
  const wrong = [];
  for (let run = SEED; run < SEED + RUNS; run++) { const did = []; await oneRun(t, run, did).catch(e => wrong.push(new Error(`run ${run}, ${did.join(', ')}: ${e.message}`, { cause: e }))); }
  assert.equal(wrong.length, 0, `${wrong.length} went wrong: ${wrong.map(one => one.message).join('\n\n')}`);
});
async function oneRun(t, run, did) {
  const random = randomFrom(seedOf(`plays ${run}`)), one = list => list[Math.floor(random() * list.length)], chance = p => random() < p;
  const floats = chance(0.25), base = floats ? floater() : chance(0.6) ? walker() : clothed(), start = chance(0.5) ? base : withOne(one(floats ? ['fly', 'sleep', 'idle'] : ['walk', 'sleep', 'idle']), { source: base, picked: chance(0.5) });
  const stateOf = source => ({ plays: playsOf(source), picked: pickedIn(source).sort(), body: bodyOf(source) });
  // The model. steps: what Undo goes along, at: where in it. visit: the same for the pictures that are open. from: the companion before it.
  let steps = [stateOf(start)], now = 0, visit = null, me = await open(t, start);
  const current = () => { const { plays, ...rest } = steps[now]; if (!visit) return { plays, ...rest }; const mine = visit.steps[visit.now], others = plays.filter(play => play.id !== visit.id);
    return { ...rest, plays: mine ? (plays.some(play => play.id === visit.id) ? plays.map(play => (play.id === visit.id ? mine : play)) : [...others, mine]) : plays }; };
  const push = next => { if (alike(next, steps[now])) return; steps = [...steps.slice(0, now + 1), next]; now++; };
  const add = play => { visit.steps = [...visit.steps.slice(0, visit.now + 1), play]; visit.now++; };
  const mine = () => visit.steps[visit.now], stateIn = source => stateOf(source);
  const same = what => {
    const wanted = current(), text = `after ${what}`;
    assert.deepEqual(stateIn(me.now()), wanted, `${text}: now()`);
    assert.deepEqual(stateIn(me.last() ?? start), wanted, `${text}: the host`);
  };
  const leave = picks => {
    assert.deepEqual(calledOtherwise(visit.from, me.now()), [], 'what was there is called as before');
    const next = current(), was = steps[now].picked, play = next.plays.find(({ id }) => id === visit.id);
    if (play && picks !== null) {
      const rest = was.filter(id => id !== play.id && (play.as === 'idle' || steps[now].plays.find(other => other.id === id).as !== play.as)), on = picks || was.includes(play.id);
      next.picked = (on ? [...rest, play.id] : was.filter(id => id !== play.id)).sort();
    }
    visit = null; push(next);
  };
  await me.tab();
  for (let i = 0; i < STEPS; i++) {
    const plays = steps[now].plays, ways = visit
      ? ['stroke', 'stroke', 'stroke', 'undo', 'undo', 'redo', 'add', 'trash', 'picture', 'use', 'back', 'escape', 'hide', 'reload', 'held']
      : ['make', 'make', ...plays.length ? ['change', 'change', 'pick', 'pick', 'delete'] : [], 'body', 'undo', 'undo', 'redo', 'reload'];
    const what = one(ways); did.push(what);
    if (what === 'make') {
      const as = one(floats ? ['fly', 'sleep', 'attack', 'idle'] : ['walk', 'sleep', 'attack', 'idle']);
      const from = me.now(), id = await me.make(as, chance(0.5) ? 'still' : null);
      visit = { id, from, steps: [null, null, playIn(me.last(), id)], now: 2, picture: 0 };
    } else if (what === 'change') {
      const { id, as } = one(plays); did.push(as);
      const from = me.now();
      await me.row(as); await me.change(id);
      visit = { id, from, steps: [playIn(me.now(), id)], now: 0, picture: 0 };
    } else if (what === 'pick') {
      const { id, as } = one(plays), next = structuredClone(steps[now]), on = !next.picked.includes(id);
      await me.row(as); if (on) await me.step(() => me.click(`own:${id}`)); else await takeOff(me, as, id);
      next.picked = (on ? [...next.picked.filter(other => as === 'idle' || plays.find(play => play.id === other).as !== as), id] : next.picked.filter(other => other !== id)).sort();
      push(next);
    } else if (what === 'delete') {
      const { id, as } = one(plays), next = structuredClone(steps[now]);
      await me.row(as); await me.step(() => me.click(`own:delete:${id}`));
      next.plays = next.plays.filter(play => play.id !== id); next.picked = next.picked.filter(other => other !== id);
      push(next);
    } else if (what === 'body') {
      const next = structuredClone(steps[now]), [c, r] = [3 + Math.floor(random() * 4), 1 + Math.floor(random() * 4)], color = one([RED, GREEN, YELLOW, VIOLET]), rows = next.body.front.art, row = rows[r].split(' ');
      const is = row[c] === color;
      me.color(color); me.stroke([c, r]); row[c] = color; rows[r] = row.join(' '); await pause();
      const body = bodyOf(me.now());
      assert.deepEqual(body.front.art, rows);
      if (!is) push({ ...next, body });                        // (a mouth can have been found by itself)
    } else if (what === 'stroke' || what === 'held') {
      if (!mine()) { did.pop(); continue; }
      const next = structuredClone(mine()), picture = visit.picture, { art } = next.pictures[picture], [w, h] = [art[0].split(' ').length, art.length], color = one([RED, GREEN, YELLOW, VIOLET]), [c, r] = [Math.floor(random() * w), Math.floor(random() * h)];
      const row = art[r].split(' '), is = row[c] === color;
      // (The paper has more room around the picture than the file: as much on the left as on the right, the rest above.)
      const [wide, high] = me.size(), on = [c + Math.floor(wide / 2) - Math.floor(w / 2), r + high - h];
      me.color(color);
      if (what === 'held') me.pointer('down', on); else me.stroke(on);
      row[c] = color; next.pictures[picture].art[r] = row.join(' ');
      if (!is) add(next);
      if (what === 'held') { me.now(); me.pointer('up', on); }
    } else if (what === 'picture') {
      const cards = me.keys().filter(key => key.startsWith('picture:')); if (!mine() || cards.length < 2) { did.pop(); continue; }
      visit.picture = Math.floor(random() * cards.length); me.click(cards[visit.picture]); await pause();
    } else if (what === 'add' || what === 'trash') {
      const key = what === 'add' ? 'row:add' : 'row:trash'; if (!mine() || me.off(key)) { did.pop(); continue; }
      // (What else goes with it, how long each shows for one, is read from what the host is told. The squares are the model's.)
      const art = mine().pictures.map(({ art }) => art);
      // (It keeps as many as it needs, a walk and a flight two: Delete then says so and does nothing.)
      const heard = me.told.length, least = () => [1, 2].some(n => me.says().includes(words('play.least', { n })));
      me.click(key); await until(() => me.told.length > heard || (what === 'trash' && least()), `${key} does something, or says why not`);
      if (me.told.length === heard) { did.push('(not that one)'); assert.ok(mine().pictures.length <= (['walk', 'fly'].includes(mine().as) ? 2 : 1), 'it could be deleted'); same(what); continue; }
      const last = playIn(me.last(), visit.id); await pause(); const open = me.keys().filter(key => key.startsWith('picture:')).findIndex(key => me.find(key).getAttribute('aria-pressed') === 'true');
      if (what === 'add') art.splice(visit.picture + 1, 0, art[visit.picture]); else art.splice(visit.picture, 1);
      assert.deepEqual(last.pictures.map(({ art }) => art), art);
      visit.picture = open; add(last);
    } else if (what === 'undo' || what === 'redo') {
      await pause();
      if (me.off(what)) { did.pop(); if (visit) assert.equal(what === 'undo' ? visit.now : visit.now + 1, what === 'undo' ? 0 : visit.steps.length, `${what} can’t be pressed`); continue; }
      me.click(what); await pause();
      if (visit) { visit.now += what === 'undo' ? -1 : 1; const cards = me.keys().filter(key => key.startsWith('picture:')); visit.picture = Math.max(0, cards.findIndex(key => me.find(key).getAttribute('aria-pressed') === 'true')); } else now += what === 'undo' ? -1 : 1;
    } else if (what === 'use') {
      if (!mine()) { did.pop(); continue; }
      await WAYS['Use it'](me); leave(true);
    } else if (what === 'back' || what === 'escape') { await WAYS[what === 'back' ? 'Back' : 'the key Escape'](me); leave(false); } else if (what === 'hide') hide();
    else if (what === 'reload') {
      // (With a word, or once the host has it: what it was told last is all there is then.)
      if (chance(0.5)) me.close(); else { await pause(60); same('before the reload'); }
      const state = current(), text = writeDraft({ source: me.last() ?? start, name: 'Pebble', was: null }), told = me.last() ?? start;
      me.close();
      me = await open(t, readDraft(text).source); me.told.push({ source: me.now(), name: 'Pebble' });
      assert.ok(alike(me.now(), told));
      visit = null; steps = [state]; now = 0;
      await me.tab();
    }
    if (visit || !['reload'].includes(what)) await pause(8);
    await until(() => alike(stateIn(me.last() ?? start), current()), 'x', 400).catch(() => {});
    same(what);
  }
  me.close();
}

// ---------- in a browser ----------
// What only a real page shows: that the companion's editor behind it is hidden and its preview goes on, that the companion does move that
// way when it's picked, and what is there once the page is loaded again.
test('in a browser: colored with the mouse, played by the companion, and still there after a reload', { timeout: 60000 }, async t => {
  const server = await serve({ csp: "default-src 'self' 'unsafe-inline' blob: data:" });
  t.after(() => server.close());
  const browser = await launchBrowser();
  t.after(() => browser.close());
  const page = await openTarget(browser.cdp);
  await page.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await page.send('Emulation.setDeviceMetricsOverride', { width: 1040, height: 700, deviceScaleFactor: 1, mobile: false });
  const run = async js => {
    const { result, exceptionDetails } = await page.send('Runtime.evaluate', { expression: `(async () => (${js}))()`, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  const wait = async (js, what) => { for (const end = Date.now() + 20000; Date.now() < end; await pause(40)) if (await run(js).catch(() => false)) return; throw new Error(`never: ${what} ${JSON.stringify(page.logs.slice(-3))}`); };
  const seenIn = `[...document.querySelectorAll('.companions-menu [data-focus]')].filter(el => el.checkVisibility({ visibilityProperty: true }))`, button = key => `${seenIn}.find(el => el.dataset.focus === ${JSON.stringify(key)})`;
  const is = (key, what = key) => wait(`!!${button(key)} && ${button(key)}.getAttribute('aria-disabled') !== 'true' && !${button(key)}.disabled`, what);
  const mouse = (type, x, y) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  const clicks = async key => {
    await is(key);
    let was = '';
    for (let i = 0; i < 60; i++) { const is = await run(`(() => { const el = ${button(key)}; el.scrollIntoView({ block: 'nearest' }); const b = el.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2].join(); })()`); if (is === was) break; was = is; await pause(40); }
    const [x, y] = was.split(',').map(Number);
    assert.ok(await run(`${button(key)}.contains(document.elementFromPoint(${x}, ${y}))`), `${key} can be clicked`);
    await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y);
  };
  const stroke = async (...squares) => {
    const [left, top, sq] = await run(`(() => { const el = ${button('grid')}, b = el.getBoundingClientRect(); return [b.left, b.top, parseFloat(el.style.getPropertyValue('--sq'))]; })()`), spot = ([c, r]) => [left + (c + 0.5) * sq, top + (r + 0.5) * sq];
    await mouse('mousePressed', ...spot(squares[0])); for (const one of squares) await mouse('mouseMoved', ...spot(one)); await mouse('mouseReleased', ...spot(squares.at(-1)));
  };
  const key = async (name, code) => { for (const type of ['rawKeyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: name, code: name, windowsVirtualKeyCode: code }); };
  const opened = async () => {
    await wait('window.__companion?.panel && document.querySelector(".companions-menu .list")', 'the menu');
    await run(`(() => { const style = document.createElement('style'); style.textContent = '#settings { position: fixed !important; inset: 0 !important; width: 100vw !important; height: 100vh !important; max-height: none !important; z-index: 9999; margin: 0 !important; }'; document.head.append(style); })()`);
  };
  const drafts = async () => (await run(`import('/engine/made-file.js').then(({ readDraft }) => window.__companion.drafts.all().length && Object.values(localStorage).map(text => text.slice(text.indexOf('{'))).map(text => { try { return readDraft(text); } catch { return null; } }).filter(one => one?.source).map(one => one.source))`)) || [];
  await page.send('Page.navigate', { url: `${server.base}/preview/index.html?lang=en` });
  await opened();
  for (const one of ['makeentry', 'make:companion', 'made:color', 'start:empty', 'kind:noLegs']) await clicks(one);
  await is('grid'); await clicks(`color:${GREEN}`);
  for (let r = 5; r < 10; r++) await stroke([4, r], [5, r], [6, r], [7, r], [8, r]);
  await clicks('tab:moves'); await is('own:make');
  // Something to know the frame of its preview by, and a place its rows are scrolled to.
  const frame = `document.querySelector('.companion-editor:not(.ed-play) iframe')`;
  await wait(`!!${frame}?.contentWindow?.document.querySelector('canvas')`, 'its preview');
  await clicks('moment:sleep'); await is('own:make:sleep');
  const scrolled = await run(`(() => { ${frame}.contentWindow.isStill = true; const el = [...document.querySelectorAll('.companion-editor *')].find(one => one.contains(${button('own:make:sleep')}) && one.scrollHeight > one.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(one).overflowY)); if (!el) return null; window.scrolls = el; el.scrollTop = 30; return el.scrollTop; })()`);
  await clicks('own:make:sleep'); await clicks('begin:still'); await is('row:add', 'its pictures');
  assert.deepEqual(await run(`(() => { const all = [...document.querySelectorAll('.companion-editor')]; return [all.length, all[0].checkVisibility(), all[1].checkVisibility(), all[1].getBoundingClientRect().height, all[0].contains(document.activeElement)]; })()`), [2, true, false, 0, true], 'the companion’s editor can’t be seen, and the keyboard is on the other');
  await clicks(`color:${RED}`);
  const [w, h] = (await run(`${button('grid')}.getAttribute('aria-label')`)).match(/\d+/g).slice(-2).map(Number);
  for (let r = 0; r < h; r++) await stroke(...Array.from({ length: w }, (_, c) => [c, r]));   // (all of it red, so that it can be told apart in the preview)
  await clicks('use'); await is('own:make:sleep', 'the companion again');
  assert.deepEqual(await run(`[${frame}.contentWindow.isStill === true, document.querySelectorAll('.companion-editor').length]`), [true, 1], 'its preview is the one that was there');
  if (scrolled) assert.ok(Math.abs(await run('window.scrolls.isConnected ? window.scrolls.scrollTop : -1') - scrolled) < 60, 'and the rows are where they were');
  const redIn = `(() => { const canvas = ${frame}.contentWindow.document.querySelector('canvas'), { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height); let n = 0; for (let i = 0; i < data.length; i += 4) if (data[i] === 0xe5 && data[i + 1] === 0x48 && data[i + 2] === 0x4d) n++; return n; })()`;
  await clicks('play:sleep');
  await wait(`${redIn} > 20`, 'the companion sleeps that way');
  // Once more on its pictures, and there the page goes.
  const before = await drafts(), [{ id }] = before.flatMap(one => one.plays ?? []);
  await clicks(`own:change:${id}`); await is('row:add', 'its pictures'); await clicks(`color:${YELLOW}`);
  const paper = (await run(`${button('grid')}.getAttribute('aria-label')`)).match(/\d+/g).slice(-2).map(Number);
  await stroke(onPaper([2, 2], [w, h], paper));
  const there = async () => (await drafts()).filter(one => one.plays?.some(play => play.id === id && seen(one, play.pictures[0].art)[2].split(' ')[2] === YELLOW));
  for (const end = Date.now() + 10000; Date.now() < end && !(await there()).length;) await pause(50);
  assert.equal((await there()).length, 1, 'it’s kept');
  await run('void (window.isLeft = true)');
  await page.send('Page.reload'); await wait('!window.isLeft', 'the page again'); await opened();
  const [last] = await there();
  assert.ok(last, 'and still there');
  assert.equal(last.picks.sleep, id);
  await clicks('makeentry');
  const [goes] = await run(`${seenIn}.map(el => el.dataset.focus).filter(key => key.startsWith('continue:'))`);
  await clicks(goes); await clicks('tab:moves'); await clicks('moment:sleep'); await clicks(`own:change:${id}`); await is('row:add', 'its pictures');
  await key('Escape', 27); await is('own:make:sleep', 'Escape goes back to the companion');
  assert.equal(await run('document.activeElement.dataset.focus'), `own:${id}`);
  assert.deepEqual(page.logs.filter(({ level }) => level === 'error'), []);
});
