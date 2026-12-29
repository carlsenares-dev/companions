// The editor's place in the menu when things take a while or go wrong (ui/drawing.js), with a page that is only
// remembered, an editor that does what it's told and drafts that answer when told to. What is seen: tools/check-menu.mjs
// drawing; the real drafts: tools/drafts.test.mjs.   node --test tools/drawing-menu.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import './live-runtime.mjs';                                  // (what the engine needs of a page while it loads)

class Node extends EventTarget {
  constructor(tag) { super(); Object.assign(this, { tag, children: [], attributes: {}, nodeType: 1, style: {}, ownerDocument: document }); }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  setAttribute(key, value) { this.attributes[key] = value; }
  getRootNode() { return document; }
  querySelector(selector) { return this.found?.[selector] ?? null; }
  contains(node) { return node === this; }
  get textContent() { return this.children.map(node => node.textContent).join(''); }
}
globalThis.document = Object.assign(new EventTarget(), { activeElement: null, hidden: false, defaultView: Object.assign(new EventTarget(), { CustomEvent }), createElement: tag => new Node(tag),
  createElementNS: (_, tag) => new Node(tag), createTextNode: textContent => ({ nodeType: 3, textContent }) });
globalThis.CSS = { escape: String };
const { createHistory } = await import('../ui/menu/history.js');
const { createDrawingMenu } = await import('../ui/drawing.js'), { createUndo } = await import('../ui/undo.js'), { STRINGS } = await import('../ui/strings.js');
const { designs } = await import('./lib/live.mjs'), { lookFor } = await import('../engine/skins.js'), { colorsOf } = await import('../ui/swatches.js');
const tick = () => new Promise(done => setImmediate(done));
Object.assign(globalThis, { requestAnimationFrame: does => setTimeout(does), cancelAnimationFrame: clearTimeout });
const painted = () => new Promise(done => setTimeout(done, 30));   // (what the page says is seen before it's at it)
const A = { source: 'A', name: 'Nova' }, B = { source: 'B', name: 'Nova' };

const me = (id, name = designs[id].name) => ({ design: { ...designs[id], id: `${id}-here`, name }, skin: 'original', look: lookFor(designs[id]) });
function start(t, own = {}) {
  const log = [], listeners = new Set(), unsent = [], places = [], redraws = [], container = new Node('div');
  const undo = createUndo({ container, redraw() {} });
  const drafts = {
    all: () => [], unsent: () => unsent, problems: () => [], on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    open: async id => ({ ...A, from: 'companion', id }),
    keep(id, source) { log.push(`keep ${id} ${source}`); return Promise.resolve({ id, became: 'kept' }); },
    use(id, { source }) { log.push(`use ${id} ${source}`); return Promise.resolve({ id, became: 'kept', onScreen: true }); },
    async flush() { log.push('flush'); return unsent; }, ...own,
  };
  let options = null, state = null, using = null;
  const pictures = [], question = Object.assign(new Node('div'), {}); // the editor's first question, and what it's told
  question.addEventListener('companions:picture', ({ detail }) => pictures.push(detail));
  const worn = { 'my-1': me('bit'), clawd: me('clawd'), 'my-2': me('bit', 'My own') };
  const editor = {
    now() { log.push('now'); return state; }, using: () => using, kept: value => log.push(`kept ${value}`), focus: () => log.push('focus'), destroy: () => log.push('destroy'),
  };
  const menu = createDrawingMenu({ drafts, undo, check() {}, build: () => ({}), redraw: () => redraws.push(1), focus: (...keys) => log.push(`focus ${keys[0]}`), show: id => log.push(`show ${id}`),
    copy: own.copy, did: own.did, open: (el, given) => { options = given; if (!given.source) el.found = { '.ed-start': question }; state = { source: given.source, name: given.name }; if (own.broken) throw new Error('no editor'); return editor; },
    made: { drawing: own.drawing ?? (() => null), isMade: own.isMade ?? (() => true) }, runtime: { getOptions: () => ({ companions: ['my-1', 'clawd', 'my-2', 'gone'] }), inspect: { all: worn } },
    settled: async () => {}, tellScreen: id => log.push(`screen ${id}`), opened: el => places.push(el), closed: el => places.splice(places.indexOf(el), 1), isOurs: () => true });
  t.after(() => { menu.destroy(); undo.destroy(); });
  return {
    menu, editor, log, places, unsent, redraws, worn, pictures, question, given: () => ({ source: options?.source, name: options?.name }), begins: () => options?.begins, button: id => menu.copyButton(worn[id]), state: about => { state = about; },
    // "Use it" is pressed, and what the editor hands over is still being checked.
    checking(work) { using = work.finally(() => { using = null; }); },
    // A button on "Make your own", and all that stands there.
    on(key) {
      if (key === 'made:color') return menu.draw;
      const row = menu.theirs().rows.find(one => one.gone?.undo?.focus === key || `discard:${one.id}` === key);
      return row.gone?.undo?.does ?? row.does.discard;
    },
    card: () => menu.theirs().rows.map(row => row.says ?? row.gone?.text).join(' '),
    press(key) { this.on(key)(false); },
    done: about => options.onDone({ design: {}, ...about }), color(about) { state = about; return options.onChange(about.source, about.name); }, back: () => options.onBack(),
    tell(answer) { for (const fn of listeners) fn(answer.id, answer); },
    words: theirs => menu.notices(theirs).map(({ text }) => text),
    async open(id = 'my-1') { await menu.openDraft(id); log.length = 0; },
    did: () => log.splice(0), others: () => options.others(), isOn: action => options.isOn(action), used: () => options.used, options: () => options,
  };
}

test('what a draft asks for besides its drawing goes into the editor, and back with each step', async t => {
  const wish = { enablePointer: true }, kept = [], m = start(t, { open: async id => ({ ...A, ...wish, from: 'draft', id }), keep(id, ...step) { kept.push(step); return Promise.resolve({ id, became: 'kept' }); } });
  await m.open();
  assert.equal(m.options().enablePointer, true);
  await m.options().onChange(B.source, B.name, wish);
  await m.options().onChange(A.source, A.name);
  assert.deepEqual(kept, [[B.source, B.name, wish], [A.source, A.name, undefined]]);
});

test('what is colored after the press on "Use it" is kept behind it, and then the editor stays', async t => {
  const answer = Promise.withResolvers(), m = start(t, { use(id, { source }) { m.log.push(`use ${id} ${source}`); return answer.promise; } });
  await m.open();
  m.color(A); m.color(B);                                      // (B while A was being checked)
  const over = m.done(A);
  assert.deepEqual(m.did(), ['keep my-1 A', 'keep my-1 B', 'use my-1 A', 'keep my-1 B']);
  answer.resolve({ id: 'my-2', became: 'as-new', from: 'my-1', text: 'Its own now.', onScreen: true });
  await over;
  assert.deepEqual([m.places.length, m.did().filter(what => /show|focus|destroy/.test(what)), m.words()], [1, [], [STRINGS['made.sinceOn'], 'Its own now.']]);
  m.color(A);
  assert.deepEqual(m.did(), ['keep my-2 A']);                  // it's a draft of the one that came out
  m.back();
  assert.deepEqual(m.did(), ['now', 'destroy', 'flush', 'show my-2', 'focus roster:my-1']);   // whose page shows it
  await m.open();
  m.back();
  assert.deepEqual(m.did(), ['now', 'destroy', 'flush', 'focus roster:my-1']);   // (one that wasn't used: where it was opened from)
});

test('with nothing colored since, its page opens, with what there was to say', async t => {
  const m = start(t, { use: async () => ({ id: 'my-2', became: 'as-new', from: 'my-1', text: 'Its own now.', onScreen: true }) });
  await m.open();
  await m.done(A);
  assert.deepEqual([m.places.length, m.did(), m.words()], [0, ['screen my-2', 'now', 'now', 'destroy', 'flush', 'show my-2', 'focus hero:onScreen'], ['Its own now.']]);
});

test('left while "Use it" is under way: the answer opens nothing and moves nothing, but says what failed', async t => {
  for (const [answer, words] of [[{ id: 'my-1', became: 'kept', onScreen: true }, []], [{ id: 'my-1', became: 'refused', refused: { code: 'half', text: 'No.' } }, ['My companion: No.']]]) {
    const ends = Promise.withResolvers(), m = start(t, { use: () => ends.promise });
    await m.open();
    const over = m.done(A);
    m.back();
    m.did();
    ends.resolve(answer);
    await over;
    assert.deepEqual([m.places.length, m.did().filter(what => what !== 'screen my-1'), m.words()], [0, [], words]);
  }
});

test('one that is there already is opened as a new one: only looked at it leaves nothing, and once it is kept the way back leads to where it is listed', async t => {
  const kept = [], m = start(t, { all: () => kept.map(id => ({ id, name: 'Nova', new: true, source: 'B' })),
    keep(id, source) { m.log.push(`keep ${source}`); if (!kept.includes(id)) kept.push(id); return Promise.resolve({ id, became: 'kept' }); } });
  const open = () => m.menu.openNew(A, 'apps:change', () => m.log.push('the page with it'));
  open();
  assert.deepEqual([m.given(), m.places.length, m.did()], [A, 1, ['focus']]);
  m.back();
  assert.deepEqual([m.places.length, m.did()], [0, ['now', 'destroy', 'flush', 'focus apps:change']]);
  open();
  m.did();
  m.color(B);
  m.back();
  assert.deepEqual([m.places.length, m.did()], [0, ['keep B', 'now', 'destroy', 'flush', 'the page with it', 'focus apps:change']]);
});

test('refused, the editor stays with the words, until the next try', async t => {
  let refused = { code: 'not-shown', text: 'It can’t be shown.' };
  const m = start(t, { use: async id => (refused ? { id, became: 'refused', refused } : { id, became: 'kept' }) });
  await m.open();
  await m.done(A);
  assert.deepEqual([m.places.length, m.words()], [1, ['It can’t be shown.']]);
  refused = null;
  await m.done(A);
  assert.deepEqual([m.places.length, m.words()], [0, []]);
});

test('an opening that was overtaken does not come', async t => {
  const first = Promise.withResolvers(), m = start(t, { open: id => (id === 'my-1' ? first.promise : Promise.resolve({ ...B })) });
  const slow = m.menu.openDraft('my-1');
  await tick();
  await m.menu.openDraft('my-2');
  first.resolve({ ...A });
  await slow;
  m.color(A);
  assert.deepEqual([m.places.length, m.did().at(-1)], [1, 'keep my-2 A']);
  m.menu.leave();
  const next = m.menu.openDraft('my-2');
  m.menu.leave();                                              // (somebody opened another page meanwhile)
  await next;
  assert.equal(m.places.length, 0);
});

test('a drawing that goes on under another id does so without a new editor, and that is said once', async t => {
  const m = start(t);
  await m.open();
  const [place] = m.places;
  m.tell({ id: 'my-9', became: 'as-new', from: 'my-1', text: 'On its own.' });
  m.tell({ id: 'my-9', became: 'kept' });
  m.color(B);
  assert.deepEqual([m.places, m.did(), m.words()], [[place], ['keep my-9 B'], ['On its own.']]);
  m.menu.notices().at(-1).close();
  assert.deepEqual(m.words(), []);
});

test('what an answer means for the bar, and that a later try is told too', async t => {
  let became = 'kept';
  const m = start(t, { keep: async id => ({ id, became, ...(became === 'refused' && { refused: { text: 'Full.' } }) }) });
  await m.open();
  const said = {};
  for (became of ['kept', 'as-new', 'refused', 'empty', 'discarded']) said[became] = await m.color(B);
  assert.deepEqual(said, { kept: true, 'as-new': true, refused: false, empty: null, discarded: null });
  m.unsent.push({ id: 'my-1', text: 'Full.' });
  m.tell({ id: 'my-1', became: 'refused', refused: { text: 'Full.' } });
  assert.deepEqual([m.words(), m.words([{ text: 'Nova: Full. Close the window again to leave it.' }])], [['Full.'], []]);   // (the host says it already)
  m.unsent.length = 0;
  m.tell({ id: 'my-1', became: 'kept' });
  assert.deepEqual([m.did(), m.words()], [['kept true'], []]);
});

test('the editor gets the colors of the companions on screen, by their names, without the one that is being colored', async t => {
  const m = start(t);
  await m.open('my-1');
  assert.deepEqual(m.others().map(({ name, colors }) => [name, colors.length]), [['Clawd', 2], ['My own', 7]]);
  await m.open('my-2');
  assert.deepEqual(m.others().map(({ name }) => name), ['Bit', 'Clawd']);
  const colors = () => m.others()[0].colors, own = colors();
  m.worn['my-1'].look = lookFor(designs.bit, 'red');
  assert.deepEqual(colors(), own, 'one that tries on another color for a moment');
  m.worn['my-1'].skin = 'gold';
  assert.deepEqual(colors(), colorsOf(designs.bit, lookFor(designs.bit, 'gold')), 'in the skin that was chosen');
});

test('the editor hears whether the companion plays with the pointer: its own switch, and off for one that is none yet', async t => {
  const m = start(t);
  await m.open();
  assert.equal(m.isOn('pointer'), false, 'as it is at first');
  m.worn['my-1'].chosen = { does: { pointer: true } };        // (as the person set it, whatever a page wants for now)
  assert.equal(m.isOn('pointer'), true);
  await m.menu.draw();
  assert.equal(m.isOn('pointer'), false);
});

test('the editor gets what the companion was last used with, also beside a draft, and nothing for one that is none yet', async t => {
  let from = 'companion';
  const m = start(t, { drawing: id => (id === 'my-1' ? { ...B, locked: false } : id === 'my-3' ? { name: 'A skin', source: null, locked: false } : null), open: async id => ({ ...A, from, id }) });
  for (from of ['companion', 'draft']) { await m.open('my-1'); assert.deepEqual([m.given().source, m.used()], ['A', 'B'], from); }
  for (const id of ['my-2', 'my-3']) { await m.open(id); assert.deepEqual([m.given().source, m.used()], ['A', null], id); }
  await m.menu.draw();
  assert.equal(m.used(), null);
});

test('strokes that are kept do not have the menu drawn again', async t => {
  const m = start(t);
  await m.open();
  m.redraws.length = 0;
  for (let i = 0; i < 5; i++) { await m.color(i % 2 ? A : B); m.tell({ id: 'my-1', became: 'kept' }); }
  assert.equal(m.redraws.length, 0);
});

test('finish takes over what is open before it returns, and sends once more after a "Use it" that is under way', async t => {
  const ends = Promise.withResolvers(), m = start(t, { use: () => ends.promise });
  await m.menu.finish();                                       // (nothing is open)
  await m.open();
  m.done(A);
  m.did();
  assert.equal(m.menu.unsaved(), true);
  const finished = m.menu.finish();
  assert.deepEqual(m.did(), ['now', 'flush']);
  let over = false;
  finished.then(() => { over = true; });
  await tick();
  assert.equal(over, false);
  ends.resolve({ id: 'my-1', became: 'refused', refused: { text: 'No.' } });
  await finished;
  assert.deepEqual([m.did().at(-1), m.places.length, m.menu.unsaved()], ['flush', 1, false]);
});

test('finish also waits for a "Use it" that the editor is still checking', async t => {
  const m = start(t), check = Promise.withResolvers();
  await m.open();
  assert.equal(m.menu.unsaved(), false);
  m.checking(check.promise.then(() => m.done(A)));
  assert.equal(m.menu.unsaved(), true);
  let over = false;
  const finished = m.menu.finish().then(() => { over = true; });
  await tick();
  assert.deepEqual([over, m.did()], [false, ['now', 'flush']]);
  check.resolve();
  await finished;
  const did = m.did();
  assert.deepEqual([did.filter(what => what.startsWith('use')).length, did.at(-1), m.menu.unsaved()], [1, 'flush', false], 'used, and what came of it is sent');
});

test('a ready shape with a name is kept when somebody leaves, whichever way; one without a name was only tried', async t => {
  const ways = { back: m => m.back(), 'another page': m => m.menu.leave(), 'the menu closes': m => m.menu.finish(), 'the page goes': () => document.defaultView.dispatchEvent(new Event('pagehide')) };
  for (const [way, go] of Object.entries(ways)) for (const [name, kept] of [['Nova', ['keep A']], ['', []]]) {
    const m = start(t);
    m.press('made:color');
    m.state({ source: 'A', name });                            // (chosen at the first question, which is no step)
    go(m);
    if (m.menu.isOpen) m.menu.leave();
    assert.deepEqual([...new Set(m.did().filter(what => what.startsWith('keep')).map(what => what.replace(/ .* /, ' ')))], kept, `${way}, ${name}`);
  }
  const m = start(t);
  m.press('made:color');
  m.state(A);
  document.defaultView.dispatchEvent(new Event('pagehide'));   // (and the page came back, and another one was chosen)
  m.state(B);
  await m.done(B);
  assert.deepEqual(m.did().filter(what => /^(keep|use)/.test(what)).map(what => what.replace(/ .* /, ' ')), ['keep A', 'use B']);
  await m.open();                                              // (a companion that was only looked at)
  m.back();
  assert.deepEqual([m.places.length, m.did().filter(what => what.startsWith('keep'))], [0, []], 'used, nothing of it is left to go on with');
});

test('finish waits for everything under way, also when the editor was left meanwhile', async t => {
  const draft = { id: 'my-1', name: 'Nova', new: true, locked: false, source: null };
  const starts = {
    '"Use it"': async (m, ends) => { m.ends.use = ends; await m.open(); m.done(A); m.back(); },
    Discard: async (m, ends) => { m.ends.discard = ends; m.press('discard:my-1'); },
    Undo: async (m, ends) => { m.press('discard:my-1'); await tick(); m.ends.undoDiscard = ends; m.list.length = 0; m.press('undo:draft:my-1'); },
  };
  for (const [name, begin] of Object.entries(starts)) {
    const list = [draft], gives = {}, answer = what => (gives[what] ? gives[what].promise : Promise.resolve({ id: 'my-1', became: 'kept' }));
    const m = Object.assign(start(t, { all: () => [...list], use: () => answer('use'), discard: () => answer('discard'), undoDiscard: () => answer('undoDiscard') }), { list, ends: gives });
    const ends = Promise.withResolvers();
    await begin(m, ends);
    assert.equal(m.menu.unsaved(), true, name);
    m.did();
    let over = false;
    const finished = m.menu.finish().then(() => { over = true; });
    await tick();
    assert.equal(over, false, name);
    ends.resolve({ id: 'my-1', became: 'kept' });
    await finished;
    assert.deepEqual([m.did().filter(what => what === 'flush').length, m.menu.unsaved()], [2, false], `${name}: what came of it is sent too`);
  }
});

test('why something is not kept goes as soon as it is, also in an editor that was opened again meanwhile', async t => {
  const m = start(t);
  m.unsent.push({ id: 'my-1', text: 'Full.' });
  await m.open();
  assert.deepEqual(m.words(), ['Full.']);
  m.unsent.length = m.redraws.length = 0;
  m.tell({ id: 'my-1', became: 'kept' });
  assert.deepEqual([m.did(), m.words(), m.redraws.length], [['kept true'], [], 1]);
});

test('"Use it" that failed because the drawing could not be kept says so once, for as long as that is so', async t => {
  for (const left of [false, true]) {
    const ends = Promise.withResolvers(), m = start(t, { use: () => ends.promise });
    await m.open();
    const over = m.done(A);
    if (left) m.back();
    const refused = { code: 'full', text: 'Full.' };
    m.unsent.push({ id: 'my-1', text: 'Full.' });
    m.tell({ id: 'my-1', became: 'refused', refused });
    ends.resolve({ id: 'my-1', became: 'refused', refused });
    await over;
    assert.deepEqual(m.words(), [left ? 'My companion: Full.' : 'Full.']);
    m.unsent.length = 0;
    m.tell({ id: 'my-1', became: 'kept' });
    assert.deepEqual(m.words(), [], left ? 'left' : 'in the editor');
  }
});

test('Discard pressed twice discards once and says nothing wrong, and Undo clears what failed before', async t => {
  const list = [{ id: 'my-1', name: 'Nova', new: true, locked: false, source: null }], [one] = list;
  let times = 0, answer = { refused: { code: 'gone', text: 'Not there.' } };
  const m = start(t, { all: () => [...list], discard: async () => { if (times++) return answer; list.length = 0; return { id: 'my-1' }; }, undoDiscard: async () => { list.push(one); return { id: 'my-1' }; } });
  const button = m.on('discard:my-1');
  for (let i = 0; i < 2; i++) button(false);
  await tick();
  assert.deepEqual([times, m.card().includes('Not there.')], [1, false]);
  // Another window brings it back, a Discard here fails, and it's discarded there: the Undo here is still the first one's.
  list.push(one);
  m.press('discard:my-1');
  await tick();
  assert.equal(m.card().includes('Not there.'), true);
  list.length = 0;
  m.press('undo:draft:my-1');
  await tick();
  assert.deepEqual([list.length, m.card().includes('Not there.')], [1, false]);
});

test('Undo in Yours waits for a new drawing to be discarded and brings it back', async t => {
  const history = createHistory(), answer = Promise.withResolvers(), nova = { ...A, id: 'my-1', new: true };
  let list = [nova];
  const m = start(t, { did: history.add, all: () => [...list],
    discard: async id => { await answer.promise; list = []; return { id }; },
    undoDiscard: async id => { list = [nova]; return { id }; } });
  m.press('discard:my-1');
  const back = history.undo();
  await tick();
  answer.resolve();
  assert.equal(await back, STRINGS['made.discardOne'].replace('{name}', nova.name));
  assert.deepEqual(m.menu.theirs().rows.map(one => [one.name, one.isUnfinished]), [['Nova', true]]);
  assert.equal(await history.redo(), null);
});

test('a menu whose Undo has a list hears of a coloring that is discarded, and takes it back there; Redo never discards it again', async t => {
  const history = createHistory(), nova = { id: 'my-1', name: 'Nova', new: false, locked: false, source: { front: ['A'] } }, name = STRINGS['made.discardOne'].replace('{name}', 'Nova');
  let list = [nova], under = 'my-1', refused = null;
  const m = start(t, { did: history.add, all: () => [...list], discard: async id => { list = list.filter(one => one.id !== id); return { id }; },
    undoDiscard: async () => { if (refused) return { refused }; list.push({ ...nova, id: under }); return { id: under }; } });
  // (On the page of each: what isn't finished, or its Undo.)
  for (const id of ['my-1', 'my-2']) m.worn[id].design.id = id;
  const button = (id, key) => m.menu.about(m.worn[id])?.buttons.find(({ focus }) => focus === key), discard = async id => { button(id, `discard:${id}`).does(); await tick(); }, ids = () => list.map(({ id }) => id);
  await discard('my-1');
  assert.deepEqual(ids(), []);
  for (let i = 0; i < 2; i++) {
    assert.ok(button('my-1', 'undo:draft:my-1'));
    assert.deepEqual([await history.undo(), ids()], [name, ['my-1']]);
    assert.equal(button('my-1', 'undo:draft:my-1'), undefined, 'and its Undo beside it is gone, too');
    assert.deepEqual([await history.redo(), ids()], [null, ['my-1']], 'whoever wants it gone discards it again');
    await discard('my-1');
    assert.deepEqual(ids(), []);
  }
  // Its own id is somebody else's by now: it's back under another, and stays there.
  under = 'my-2';
  assert.deepEqual([await history.undo(), await history.redo(), ids()], [name, null, ['my-2']]);
  // Whatever became of it since stays, too: colored, or with another name.
  for (const newer of [{ source: { front: ['AB'] } }, { name: 'Vega' }]) {
    await discard('my-2');
    await history.undo();
    list = [{ ...nova, id: 'my-2', ...newer }];
    assert.deepEqual([await history.redo(), list], [null, [{ ...nova, id: 'my-2', ...newer }]]);
  }
  list = [{ ...nova, id: 'my-2' }];
  await discard('my-2');
  button('my-2', 'undo:draft:my-2').does();
  await tick();
  assert.deepEqual([await history.undo(), ids()], [null, ['my-2']]);
  // What couldn't be brought back can be tried again; one that nobody has any more doesn't stand in the way of the one before it.
  await discard('my-2');
  refused = { code: 'not-restored', text: 'No.' };
  assert.equal(await history.undo(), false);
  refused = { code: 'gone', text: 'Not there.' };
  assert.equal(await history.undo(), false);
  assert.equal(await history.undo(), null);
});

test('an editor that can not be opened leaves the menu as it was, and says so', async t => {
  const m = start(t, { broken: true }), { error } = console;
  console.error = () => {};
  try { await m.menu.openDraft('my-1'); } finally { console.error = error; }
  assert.deepEqual([m.places.length, m.menu.isOpen, m.words()], [0, false, [STRINGS['made.no.failed']]]);
});

test('a host without the editor loads nothing of it: the menu imports neither this part nor anything from maker/', () => {
  const ui = new URL('../ui/', import.meta.url), files = readdirSync(ui, { recursive: true }).filter(name => name.endsWith('.js'));
  assert.ok(files.includes('drawing.js') && files.includes('menu.js'));
  const wrong = files.flatMap(name => [...readFileSync(new URL(name, ui), 'utf8').matchAll(/(?:from|import\()\s*'([^']+)'/g)].map(([, from]) => `${name}: ${from}`))
    .filter(line => /\/drawing\.js$|\/maker\//.test(line));
  assert.deepEqual(wrong, []);
});

// ---------- a copy of one of ours, and a picture ----------
const COPY = { of: ({ id }) => (id === 'bit-here' ? null : { source: `copy of ${id}` }), offered: id => id !== 'gone-here' }, OURS = { copy: COPY, isMade: id => id.startsWith('my-') };

test('a copy of one of ours opens with its name; left without a change nothing is kept, a changed one is', async t => {
  const m = start(t, OURS), press = () => m.button('clawd').dispatchEvent(new Event('click'));
  m.worn['clawd-here'] = m.worn.clawd;                         // (the page it stands on asks for it by its design's id)
  assert.equal(m.button('clawd').textContent, STRINGS['made.copyThis']);
  press();
  assert.deepEqual([m.places.length, m.button('clawd').textContent, m.button('clawd').attributes['aria-busy']], [0, 'Copying Clawd…', 'true'], 'it says so before it stands still for it');
  press();                                                     // (a second press asks for nothing)
  await painted();
  assert.deepEqual([m.places.length, m.given()], [1, { source: 'copy of clawd-here', name: 'My Clawd' }]);
  m.did(); m.back();
  assert.deepEqual([m.places.length, m.did()], [0, ['now', 'destroy', 'flush', 'focus made:copy']]);
  press();
  await painted();
  m.did(); m.color(B); m.back();
  const [kept, ...others] = m.did().filter(what => what.startsWith('keep'));
  assert.match(kept, /^keep my-[a-z0-9]{12} B$/);
  assert.deepEqual(others, []);
});

test('the editor is told of a copy and of what an app’s icon gave that it begins, so its colors get their names there, and of what goes on that it doesn’t', async t => {
  const m = start(t, OURS);
  m.menu.openCopy('clawd', 'made:copy');
  await painted();
  assert.deepEqual([m.given().source, m.begins()], ['copy of clawd-here', true]);
  m.menu.openNew({ source: 'of an icon', name: 'Barrow' }, 'apps:change');
  assert.deepEqual([m.given(), m.begins()], [{ source: 'of an icon', name: 'Barrow' }, true]);
  await m.open('my-2');
  assert.deepEqual([m.given().source, m.begins()], ['A', false]);
});

test('no button for one that can’t be copied, one somebody made, or without a host that copies', t => {
  const m = start(t, OURS);
  m.worn['my-3'] = { design: { ...m.worn.clawd.design, id: 'my-3' } };
  m.worn.gone = { design: { ...m.worn.clawd.design, id: 'gone-here' } };
  assert.deepEqual([m.button('my-3'), m.button('gone'), start(t, { isMade: OURS.isMade }).button('clawd')], [null, null, null]);
});

test('a copy that fails says so, and one that was overtaken doesn’t open any more', async t => {
  const m = start(t, OURS);
  m.menu.openCopy('my-1', 'made:copy');                        // (Bit: nothing comes of it here)
  await painted();
  assert.deepEqual([m.places.length, m.words()], [0, [STRINGS['made.noCopy'].replace('{name}', m.worn['my-1'].design.name)]]);
  m.menu.openCopy('clawd', 'made:copy');
  await m.open('my-2');
  await painted();
  assert.deepEqual([m.places.length, m.given().source], [1, 'A']);
});

test('a picture from outside opens the editor, and its first question hears of the file', t => {
  const m = start(t, OURS), file = { name: 'a.png' };
  m.menu.openPicture(file, 'made:drop');
  assert.deepEqual([m.places.length, m.given(), m.pictures], [1, { source: null, name: '' }, [file]]);
  m.did(); m.back();
  assert.deepEqual(m.did(), ['now', 'destroy', 'flush', 'focus made:drop']);
});
test('a picture from a page that has nothing to go back to: the way back leads where it is told, once something was kept', t => {
  const m = start(t, OURS), kept = [];
  m.menu.openPicture({ name: 'a.png' }, 'apps:picture', () => kept.push('there'));
  m.did(); m.back();
  assert.deepEqual([kept, m.did()], [[], ['now', 'destroy', 'flush', 'focus apps:picture']]);
});

// ---------- what the first question tells, and what it's asked (maker/editor/start.js) ----------
const OUT = { back: m => m.back(), 'another page': m => m.menu.leave(), 'the menu closes': m => m.menu.finish(), 'the page goes': () => document.defaultView.dispatchEvent(new Event('pagehide')) };
// Something was chosen at the first question, and it's on the grid.
function begun(m, way, about) { m.state(about); m.places[0].dispatchEvent(new CustomEvent('companions:begun', { detail: { way } })); }
const keptIn = m => m.did().filter(what => what.startsWith('keep')).map(what => what.replace(/ .* /, ' '));
const escape = () => Object.assign(new Event('keydown', { cancelable: true }), { key: 'Escape' });

test('what began with a picture is kept as soon as it’s on the grid, with or without a name, and once whichever way somebody leaves', async t => {
  for (const [way, go] of Object.entries(OUT)) for (const name of ['', 'Nova']) {
    const m = start(t);
    m.press('made:color');
    begun(m, 'picture', { source: 'P', name });
    assert.deepEqual(m.did().filter(what => /^(keep|flush)/.test(what)).map(what => what.replace(/ .* /, ' ')), ['keep P', 'flush'], 'at once, and sent');
    go(m);
    if (m.menu.isOpen) m.menu.leave();
    assert.deepEqual(keptIn(m), [], `${way}, ${name}`);
  }
  // Used without a stroke, nothing of it is left to go on with.
  const m = start(t);
  m.press('made:color');
  begun(m, 'picture', { source: 'P', name: '' });
  await m.done({ source: 'P', name: '' });
  assert.deepEqual([m.places.length, keptIn(m)], [0, ['keep P']]);
});

test('a copy of one of ours nobody touched isn’t kept, with or without a name, and one that was changed is', t => {
  for (const [way, go] of Object.entries(OUT)) for (const name of ['', 'Nova']) {
    const m = start(t);
    m.press('made:color');
    begun(m, 'companion', { source: 'C', name });
    go(m);
    if (m.menu.isOpen) m.menu.leave();
    assert.deepEqual(keptIn(m), [], `${way}, ${name}`);
  }
  const m = start(t);
  m.press('made:color');
  begun(m, 'companion', A);
  m.color(B); m.back();
  assert.deepEqual(keptIn(m), ['keep B']);
});

test('the draft and Use it remember a picture start unless a different beginning takes its place', async t => {
  for (const replace of [false, true]) {
    const starts = [], m = start(t, {
      async keep(id, source, name, wish) { starts.push(wish?.fromPicture); return { id, became: 'kept' }; },
      async use(id, about) { starts.push(about.fromPicture); return { id, became: 'kept' }; },
    });
    m.press('made:color');
    begun(m, 'picture', A);
    if (replace) begun(m, null, A);
    await m.color(B);
    await m.done(B);
    assert.deepEqual(starts, [true, !replace, !replace]);
  }
});

test('after an Undo back to the question, what is chosen there next counts', t => {
  for (const [way, about, kept] of [[null, A, ['keep A']], [null, { source: 'A', name: '' }, []], ['companion', A, []], ['picture', { source: 'Q', name: '' }, ['keep Q']]]) {
    const m = start(t);
    m.press('made:color');
    begun(m, 'picture', { source: 'P', name: '' });
    m.state({ source: null, name: '' });
    m.did();
    begun(m, way, about);
    m.back();
    assert.deepEqual(keptIn(m), kept, `${way}, ${about.name}`);
  }
});

test('Escape and the editor’s Back go one page back first, wherever the keyboard’s focus is', t => {
  const ways = { 'the editor’s Back': m => m.back(), 'Escape in the editor': m => m.places[0].dispatchEvent(escape()), 'Escape with the focus on nothing': () => document.dispatchEvent(escape()) };
  for (const [way, go] of Object.entries(ways)) {
    const m = start(t);
    let page = true;                                           // (there is a screen before this one in the editor)
    m.editor.back = () => { const was = page; page = false; return was; };
    m.press('made:color');
    m.did();
    go(m);
    assert.deepEqual([page, m.places.length, m.did()], [false, 1, []], way);
    go(m);
    // (From the question the editor is left as before: not when the focus is on nothing.)
    assert.equal(m.places.length, way.includes('nothing') ? 1 : 0, way);
    m.menu.leave();
  }
});

test('dropped files are the first question’s when it takes them, and nobody’s here without it', async t => {
  const m = start(t), files = [{ name: 'a.png' }], heard = [], otherwise = () => {};
  let takes = true;
  m.question.addEventListener('companions:dropped', e => { heard.push(e.detail); if (takes) e.preventDefault(); });
  assert.equal(m.menu.takeFiles(files, otherwise), false, 'no editor');
  m.press('made:color');
  assert.equal(m.menu.takeFiles(files, otherwise), true);
  assert.deepEqual(heard, [{ files, otherwise }]);
  takes = false;
  assert.equal(m.menu.takeFiles(files, otherwise), false, 'it doesn’t want them');
  await m.open();
  assert.equal(m.menu.takeFiles(files, otherwise), false, 'on the grid');
});

test('what stands on its page is there as plain data too: the button that changes it, and what isn’t finished, with Undo once it’s discarded', async t => {
  let list = [{ id: 'my-1', name: 'Nova', source: 'B', new: false }];
  const m = start(t, { all: () => [...list], drawing: () => ({ source: 'A' }), discard: async id => { list = []; return { id }; }, undoDiscard: async id => { list = [{ id, name: 'Nova', source: 'B' }]; return { id }; } });
  const { worn, menu } = m, buttons = said => said.buttons.map(({ focus, text }) => [focus, text]);
  worn['my-1'].design.id = 'my-1';
  assert.equal(menu.edit(worn['my-1']), null, 'one with something unfinished goes on with that');
  const said = menu.about(worn['my-1']);
  assert.deepEqual([said.bold, said.text, buttons(said)], [STRINGS['made.unfinishedChanges'], '', [['continue:my-1', STRINGS['made.continue']], ['discard:my-1', STRINGS['made.discard']]]]);

  said.buttons[1].does(true);
  await tick();
  const back = menu.about(worn['my-1']);
  assert.deepEqual([back.text, buttons(back)], [STRINGS['made.changesDiscarded'], [['undo:draft:my-1', STRINGS.undo]]]);
  assert.deepEqual([menu.edit(worn['my-1']).focus, menu.edit(worn['my-1']).text], ['made:edit', STRINGS['made.edit']]);
  back.buttons[0].does();
  await tick();
  assert.equal(menu.about(worn['my-1']).buttons.length, 2, 'and it goes on');
  list = [{ id: 'my-1', name: 'Nova', locked: true }];
  assert.deepEqual(menu.about(worn['my-1']), { text: STRINGS['made.draft.no.locked'] });
  list = [];
  await tick();
  assert.equal(menu.about(worn.clawd), null);
});

test('whether files that are held over the menu would be taken for a picture to begin with', async t => {
  const m = start(t);
  assert.equal(m.menu.takesPicture(), false, 'nothing is open');
  m.menu.openNew(null, 'made:color');
  const [place] = m.places;
  assert.equal(m.menu.takesPicture(), false, 'something is on the grid');
  place.found = { '.ed-start:not(.ed-play-start, .ed-at-way), .ed-start .ed-way-picture': m.question };
  assert.equal(m.menu.takesPicture(), true);
});
