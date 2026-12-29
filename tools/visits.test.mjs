// Visits to an editor in the menu (ui/visits.js), with two pretend kinds of things that are colored: "drawings", which are known
// by their id and can always be tried again, and "skins", which are known by their companion and their id, and of which a step can
// be lost for good. Their editors and their drafts do what they're told. A companion's own editor in the menu:
// tools/drawing-menu.test.mjs.   node --test tools/visits.test.mjs
import { openPage, press, send } from './lib/pretend-page.mjs';   // (first: it sets up a page without a browser)
import { design } from './live-runtime.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { STRINGS } from '../ui/strings.js';
import { createVisits } from '../ui/visits.js';

const tick = () => new Promise(done => setImmediate(done));
const FULL = { code: 'full', text: 'Full.' }, GONE = { code: 'gone', text: 'It’s gone.' };

// One of the editors: what is on its grid, with a stroke that can still be held.
function editorOf(v, what, given, log) {
  let now = { ...v.opensWith }, held = null, using = null, pages = 0;
  const tell = () => given.onChange(now[what], now.name, now.why);
  const put = (colored, { name = now.name, why } = {}) => { now = { [what]: colored, name, why }; return tell(); };
  const end = () => { if (held) { const [colored, more] = held; held = null; put(colored, more); } };
  return {
    now() { end(); return { [what]: now[what], name: now.name }; },
    using: () => using, kept: value => log.push(`bar ${value}`), focus: () => log.push(`focus ${v.id}`), destroy() { end(); log.push(`closed ${v.id}`); },
    // What somebody does: a step, and what the bar says of it; a stroke that isn't over yet; “Use it”, first still being checked.
    color: put, hold(...stroke) { held = stroke; }, goBack: () => given.onBack(), others: () => given.others().map(({ name }) => name),
    use(about = this.now()) { return given.onDone({ design: {}, ...about }); },   // (about: what was on the grid when it was pressed, if that was before)
    into() { pages++; }, back: () => pages > 0 && !!pages--,     // (a page of its own over its first one, and one page back there, if there is one)
    checking(work) { using = work.finally(() => { using = null; }); },
  };
}

function start(t) {
  const { body } = openPage(), log = [], heard = [], places = [];
  const all = Object.fromEntries(['bit', 'clawd', 'fox'].map(id => [id, { design: design(id), skin: 'original' }]));
  const m = { log, heard, places, redraws: 0, onRedraw: null, settled: Promise.resolve(), did: () => log.splice(0) };
  const visits = m.visits = createVisits({
    drafts: { flush: async () => { log.push('flush'); await m.flushing; } }, runtime: { getOptions: () => ({ companions: ['bit', 'clawd', 'fox'] }), inspect: { all } },
    undo: { say: text => heard.push(text) }, redraw() { m.redraws++; m.onRedraw?.(); }, settled: () => m.settled, isOurs: () => true,
    opened(el) { places.push(el); body.append(el); }, closed(el) { places.splice(places.indexOf(el), 1); el.remove(); } });
  // A kind. its.does.keep and its.does.use: what they answer, else that it's kept.
  function pretend(what, isAbout, more = {}) {
    const its = { unsent: [], does: {}, editor: null, asked: [] }, called = v => (v.for ? `${v.for} ${v.id}` : v.id);
    const answer = (does, v, ...rest) => its.does[does]?.(v, ...rest) ?? Promise.resolve({ id: v.id, became: 'kept' });
    const mine = visits.add({ what, isAbout,
      open(v, on) { if (its.broken) throw new Error('no editor'); return (its.editor = editorOf(v, what, on, log)); },
      keep(v, colored, name, why) { log.push(`keep ${called(v)}: ${colored}${why ? `, ${why}` : ''}`); return answer('keep', v, colored, why); },
      use(v, about) { log.push(`use ${called(v)}: ${about[what]}`); return answer('use', v, about); },
      unsent: () => its.unsent, nameOf: one => `The ${what} ${called(one)}`, companion: v => v.for ?? v.id,
      since: v => `${called(v)} as it was then.`, used: v => log.push(`page of ${called(v)}`), back: v => log.push(`back from ${called(v)}${v.isOut ? ', used' : ''}`),
      through: v => { log.push(`through ${called(v)}`); its.does.through?.(v); }, ...more });
    return Object.assign(its, mine, { open: () => mine.open, begin: (id, given = {}) => { const v = mine.begin({ id, from: 'a button', label: `Coloring ${id}`, opensWith: { [what]: 'as it was', name: 'Nova' }, ...given }); log.length = 0; return v; } });
  }
  m.drawings = pretend('source', (v, { id }) => v.id === id);
  m.skins = pretend('skin', (v, one) => v.for === one.for && v.id === one.id, {
    lost(v, no) { m.skins.asked.push(no); return no.why === 'colors' ? `Too many colors in ${v.last.name}.` : no.refused?.code === 'gone' ? `${v.last.name} is lost.` : null; } });
  m.words = theirs => visits.notices(theirs).map(({ text }) => text);
  t.after(() => visits.leave());
  return m;
}
const escape = () => press(document.body.querySelector('.companion-maker'), 'Escape');

// ---------- one after the other ----------
test('there is one visit at a time, of whichever kind: the next one ends it, and has it kept', async t => {
  const m = start(t);
  m.drawings.begin('d1');
  m.drawings.editor.hold('red');
  const skin = m.skins.open;
  assert.deepEqual([m.visits.isOpen, m.drawings.open().id, skin()], [true, 'd1', null]);
  const v = m.skins.begin('s1', { for: 'bit' });
  assert.deepEqual([m.places.length, m.places[0] === v.el, v.el.getAttribute('aria-label')], [1, true, 'Coloring s1']);
  assert.deepEqual([m.drawings.open(), m.skins.open() === v, m.drawings.editor.now().source], [null, true, 'red']);
  m.skins.editor.hold('blue');
  m.drawings.begin('d2');
  assert.deepEqual([m.places.length, m.drawings.open().id, m.skins.open()], [1, 'd2', null]);
  // What each of them was asked for, in order.
  m.drawings.editor.hold('green');
  m.skins.begin('s2', { for: 'bit' });
  m.did();
  m.skins.editor.hold('gold');
  m.skins.editor.goBack();
  assert.deepEqual(m.did(), ['keep bit s2: gold', 'closed s2', 'flush', 'back from bit s2']);
  assert.deepEqual([m.visits.isOpen, m.places.length, m.visits.leave()], [false, 0, false]);
});

test('Back and Escape go one page back in an editor that has one, and only then out of it', t => {
  const m = start(t);
  for (const goes of [() => m.skins.editor.goBack(), escape]) {
    m.skins.begin('s1', { for: 'bit' }); m.did();
    m.skins.editor.into();
    goes();
    assert.deepEqual([m.visits.isOpen, m.did()], [true, []]);
    goes();
    assert.deepEqual([m.visits.isOpen, m.did()], [false, ['closed s1', 'flush', 'back from bit s1']]);
  }
});

test('the colors at hand are those of the others on screen: which companion is colored, its kind says', t => {
  const m = start(t), name = id => design(id).name;
  m.drawings.begin('clawd');
  assert.deepEqual(m.drawings.editor.others(), [name('bit'), name('fox')]);
  m.skins.begin('clawd', { for: 'fox' });                      // (a skin that has the id of a companion, by chance)
  assert.deepEqual(m.skins.editor.others(), [name('bit'), name('clawd')]);
});

test('an opening that was overtaken doesn’t come, also by one of the other kind', async t => {
  for (const [first, second] of [['drawings', 'skins'], ['skins', 'drawings'], ['drawings', 'drawings']]) {
    const m = start(t), slow = Promise.withResolvers(), opens = async (kind, id, ask) => { const found = await m[kind].find({ id, for: 'bit' }, ask); if (found) m[kind].begin(id, { for: 'bit' }); };
    const late = opens(first, 'slow', () => slow.promise);
    await tick();
    await opens(second, 'fast', async () => ({}));
    slow.resolve({});
    await late;
    assert.deepEqual([m.places.length, m[second].open().id], [1, 'fast'], `${first}, ${second}`);
    // One that can't be opened, and was overtaken: nobody asks for it any more.
    const no = m.skins.find({ id: 'no', for: 'bit' }, async () => ({ refused: GONE }));
    m.visits.leave();                                          // (somebody goes to another page)
    assert.deepEqual([await no, m.words(), m.visits.isOpen], [null, [], false]);
    const isWanted = m.visits.next();
    assert.equal(isWanted(), true);
    m.drawings.begin('d1');
    assert.equal(isWanted(), false);
  }
  const m = start(t);
  m.settled = tick().then(() => { m.log.push('settled'); });   // (names that are typed are kept first)
  assert.equal(await m.skins.find({ id: 's1', for: 'bit' }, async () => { m.log.push('asked'); return { refused: GONE }; }), null);
  assert.deepEqual([m.did(), m.words()], [['settled', 'asked'], ['The skin bit s1: It’s gone.']]);
});

test('an editor that can’t be opened leaves nothing behind, and that is said', t => {
  const m = start(t), { error } = console;
  m.drawings.begin('d1');
  m.skins.broken = true;
  console.error = () => {};
  try { assert.equal(m.skins.begin('s1', { for: 'bit' }), null); } finally { console.error = error; }
  assert.deepEqual([m.places.length, m.visits.isOpen, m.words(), m.visits.unsaved()], [0, false, [STRINGS['made.no.failed']], false]);
});

// ---------- the bar, and what is heard ----------
const ANSWERS = [
  ['kept', { became: 'kept' }, true], ['on its own', { became: 'as-new', from: 'x', text: 'New.' }, true], ['refused', { became: 'refused', refused: FULL }, false],
  ['refused without another word', { refused: GONE }, false], ['kept, and refused', { became: 'kept', refused: FULL }, false], ['on its own, and refused', { became: 'as-new', from: 'x', text: 'New.', refused: FULL }, false],
  ['nothing in it', { became: 'empty' }, null], ['discarded', { became: 'discarded' }, null],
];
test('the bar says of a step what the answer says: one that says no is “not kept”, whatever else is in it', async t => {
  const m = start(t);
  for (const kind of ['drawings', 'skins']) for (const [name, answer, bar] of ANSWERS) {
    m[kind].begin('x', { for: 'bit' });
    m[kind].does.keep = async () => answer;
    assert.equal(await m[kind].editor.color('red'), bar, `${kind}, ${name}`);
    // The same from a later try, which the bar can only hear of here.
    m[kind].unsent = [{ id: 'x', for: 'bit', text: 'Full.' }];
    m[kind].begin('x', { for: 'bit' });
    m[kind].unsent = [];
    m[kind].heard({ id: 'x', for: 'bit', ...answer, from: undefined });
    assert.deepEqual(m.did(), bar === false ? [] : [`bar ${bar}`], `${kind}, ${name}, later`);
  }
});

test('whether something is about the open one, its kind says: not one of the other kind, nor another companion’s with the same id', t => {
  const m = start(t), v = m.skins.begin('x', { for: 'bit' });
  assert.equal(m.drawings.heard({ id: 'x', became: 'kept' }), false);
  assert.equal(m.skins.heard({ id: 'x', for: 'clawd', became: 'as-new', from: 'x', text: 'Clawd’s.' }), false);
  assert.equal(m.drawings.heard({ id: 'y', became: 'as-new', from: 'x', text: 'A drawing.' }), false);
  assert.equal(m.skins.heard({ for: 'bit' }), false, 'without an answer, and about none');
  assert.deepEqual([v.id, m.words()], ['x', ['The skin clawd x: Clawd’s.', 'The source y: A drawing.']]);
  m.redraws = 0;
  assert.equal(m.skins.heard({ id: 'x', for: 'bit', became: 'kept' }), true);
  assert.equal(m.skins.heard({ id: 'x', for: 'bit' }), true);
  assert.equal(m.redraws, 0, 'nothing has to be drawn again for a step that is kept');
  assert.equal(m.skins.heard({ id: 'y', for: 'bit', became: 'as-new', from: 'x', text: 'New.' }), true);
  m.did();
  m.skins.editor.color('red');
  assert.deepEqual([v.id, m.did(), m.words().at(-1)], ['y', ['keep bit y: red'], 'New.'], 'the same visit goes on with the new id');
});

test('why something isn’t kept stands above the menu for every kind, by its name but for the open one, as long as it’s so', t => {
  const m = start(t);
  m.drawings.unsent = [{ id: 'd1', text: 'Full.' }, { id: 'd2', text: null }];
  m.skins.unsent = [{ id: 's1', for: 'bit', text: 'No room.' }];
  assert.deepEqual(m.words(), ['The source d1: Full.', 'The skin bit s1: No room.']);
  m.skins.begin('s1', { for: 'bit' });
  assert.deepEqual(m.words(), ['The source d1: Full.', 'No room.']);
  assert.deepEqual(m.words([{ text: 'Sunset: No room. Close it again.' }]), ['The source d1: Full.'], 'what the host says already');
  assert.ok(m.visits.notices().every(({ close }) => !close));
  m.drawings.unsent = m.skins.unsent = [];
  assert.deepEqual(m.words(), []);
});

// ---------- leaving with something that isn't kept ----------
const WAYS = { Back: m => m.skins.editor.goBack(), Escape: escape, 'another page': m => m.visits.leave(), 'another one is opened': m => m.drawings.begin('d1') };

test('a step there is nothing to keep of, with a reason: said when somebody leaves, whichever way, and not before', async t => {
  for (const [way, go] of Object.entries(WAYS)) for (const last of ['told', 'still held']) {
    const m = start(t);
    m.skins.begin('s1', { for: 'bit' });
    m.skins.does.keep = async (v, colored) => (colored ? { id: v.id, became: 'kept' } : { id: v.id, became: 'empty' });
    m.skins.editor.color('red', { name: 'Sunset' });
    m.skins.unsent = [{ id: 's1', for: 'bit', text: null }];   // (the step before it still waits)
    if (last === 'told') await m.skins.editor.color(null, { why: 'colors' }); else m.skins.editor.hold(null, { why: 'colors' });
    assert.deepEqual(m.words(), [], `${way}, ${last}: its bar says it`);
    go(m);
    await tick();
    assert.deepEqual([m.words(), m.skins.open()], [['Too many colors in Sunset.'], null], `${way}, ${last}`);
    // Closed, it stays closed.
    m.visits.notices()[0].close();
    await tick();
    assert.deepEqual(m.words(), [], `${way}, ${last}`);
  }
});

test('nothing is said when the reason is none for its kind, when the next step is kept, or when its kind has no such words', async t => {
  const m = start(t);
  m.skins.begin('s1', { for: 'bit' });
  await m.skins.editor.color(null, { why: 'unchanged' });
  m.skins.editor.goBack();
  m.skins.begin('s1', { for: 'bit' });
  await m.skins.editor.color(null, { why: 'colors' });
  await m.skins.editor.color('red');
  m.skins.editor.goBack();
  assert.deepEqual([m.words(), m.skins.asked.filter(({ why }) => why === 'colors').length], [[], 0]);
  m.drawings.begin('d1');
  m.drawings.does.keep = async v => ({ id: v.id, refused: GONE });
  await m.drawings.editor.color(null, { why: 'colors' });
  await m.drawings.editor.color('red');
  assert.deepEqual([m.words(), m.visits.unsaved()], [[], false]);
  m.drawings.editor.goBack();
  assert.deepEqual([m.words(), await m.visits.finish()], [[], null]);
});

test('a step that is refused and not tried again: why, as long as the editor is open, and what is lost once it’s left', async t => {
  for (const [way, go] of Object.entries(WAYS)) {
    const m = start(t), sent = [];
    m.skins.begin('s1', { for: 'bit' });
    m.skins.does.keep = async (v, colored) => { sent.push(colored); return { refused: GONE }; };
    m.redraws = 0;
    assert.equal(await m.skins.editor.color('red', { name: 'Sunset' }), false);
    assert.deepEqual([m.words(), m.redraws, m.visits.unsaved()], [['It’s gone.'], 1, true]);
    go(m);
    await tick();
    assert.deepEqual([m.words(), m.visits.unsaved(), sent], [['Sunset is lost.'], false, ['red', 'red']], way);   // (it was sent once more)
  }
  // Refused only after somebody left: said then. And a step after it that is kept takes it back.
  const m = start(t), late = Promise.withResolvers();
  m.skins.begin('s1', { for: 'bit' });
  m.skins.does.keep = () => late.promise;
  m.skins.editor.hold('red', { name: 'Sunset' });
  m.skins.editor.goBack();
  assert.deepEqual(m.words(), []);
  late.resolve({ refused: GONE });
  await tick();
  assert.deepEqual(m.words(), ['Sunset is lost.']);
  m.visits.notices()[0].close();
  m.skins.begin('s1', { for: 'bit' });
  m.skins.does.keep = async (v, colored) => (colored === 'red' ? { refused: GONE } : { id: v.id, became: 'kept' });
  await m.skins.editor.color('red');
  m.redraws = 0;
  await m.skins.editor.color('blue');
  assert.deepEqual([m.words(), m.redraws], [[], 1]);
  m.skins.editor.goBack();
  assert.deepEqual(m.words(), []);
});

test('refused and tried again is nothing lost: the reason stands there by itself until it’s kept', async t => {
  const m = start(t);
  m.skins.begin('s1', { for: 'bit' });
  m.skins.does.keep = async v => { m.skins.unsent = [{ id: 's1', for: 'bit', text: 'Full.' }]; m.skins.heard({ id: v.id, for: 'bit', became: 'refused', refused: FULL }); return { id: v.id, became: 'refused', refused: FULL }; };
  assert.equal(await m.skins.editor.color('red'), false);
  assert.deepEqual([m.words(), m.skins.asked], [['Full.'], []]);
  // The next try, with the editor still open: the bar hears of it, and nothing is lost by leaving.
  m.skins.unsent = [];
  m.did();
  m.skins.heard({ id: 's1', for: 'bit', became: 'kept' });
  assert.deepEqual([m.did(), m.words()], [['bar true'], []]);
  m.skins.editor.goBack();
  assert.deepEqual([m.words(), m.skins.asked], [[], []]);
  // Left before that.
  m.skins.begin('s1', { for: 'bit' });
  await m.skins.editor.color('red');
  m.skins.editor.goBack();
  assert.deepEqual([m.words(), m.skins.asked], [['The skin bit s1: Full.'], []]);
});

test('one that goes on as another one, and is kept as that only at a later try: it’s tried again all the while, and then the bar says so', async t => {
  const m = start(t), { skins } = m;
  skins.begin('s1', { for: 'bit' });
  skins.does.keep = async v => { skins.unsent = [{ id: 's2', for: v.for, text: 'Full.' }]; return { id: 's2', became: 'refused', refused: FULL }; };
  assert.equal(await skins.editor.color('red'), false);
  assert.deepEqual([m.words(), skins.asked], [['The skin bit s2: Full.'], []], 'said once, and nothing is lost');
  skins.unsent = [];
  m.did();
  skins.heard({ id: 's2', from: 's1', for: 'bit', became: 'as-new', text: 'It goes on as another one.' });
  assert.deepEqual([m.did(), m.words()], [['bar true'], ['It goes on as another one.']]);
  skins.editor.goBack();
  assert.deepEqual([m.words(), skins.asked], [['It goes on as another one.'], []]);
});

// Three ways a later answer comes: to the step, to whoever listens to the drafts, or to both, as with the real ones (they listen first).
test('an answer about an older step changes nothing that is known of a newer one', async t => {
  for (const [way, go] of Object.entries({ ...WAYS, closing: m => m.visits.finish() })) for (const first of ['waits', 'was refused']) {
    const m = start(t), { skins, visits } = m, older = Promise.withResolvers(), sent = [], waits = text => { skins.unsent = text === undefined ? [] : [{ id: 's1', for: 'bit', text }]; };
    skins.begin('s1', { for: 'bit' });
    skins.does.keep = (v, colored) => { sent.push(colored); return colored === 'red' ? older.promise : Promise.resolve({ refused: GONE }); };
    const bar = skins.editor.color('red', { name: 'Sunset' });
    waits(null);
    if (first === 'was refused') {
      waits('Full.');
      skins.heard({ id: 's1', for: 'bit', became: 'refused', refused: FULL });
      older.resolve({ id: 's1', became: 'refused', refused: FULL });
      assert.equal(await bar, false);
    }
    assert.equal(await skins.editor.color('blue'), false);
    const also = first === 'was refused' ? ['Full.'] : [];
    assert.deepEqual([m.words(), visits.unsaved()], [[...also, 'It’s gone.'], true], `${way}, ${first}: said while the older one still waits`);
    waits();
    m.did();
    m.redraws = 0;
    skins.heard({ id: 's1', for: 'bit', became: 'kept' });
    older.resolve({ id: 's1', became: 'kept' });
    await bar;
    assert.deepEqual([m.did(), m.words(), visits.unsaved(), m.redraws > 0], [[], ['It’s gone.'], true, true], `${way}, ${first}: the bar still says that it isn’t kept`);
    const said = await go(m);
    await tick();
    assert.deepEqual([sent, m.words()], [['red', 'blue', 'blue'], [way === 'closing' ? 'It’s gone.' : 'Sunset is lost.']], `${way}, ${first}`);
    if (way === 'closing') assert.equal(said, 'Sunset is lost.', first);
  }
});

test('an older step isn’t sent again after a newer one was kept, also when “Use it” with it was refused', async t => {
  const m = start(t), { skins } = m, ends = Promise.withResolvers();
  skins.begin('s1', { for: 'bit' });
  skins.does = { keep: async () => ({ refused: GONE }), use: () => ends.promise };
  await skins.editor.color('red');
  const over = skins.editor.use();
  skins.does.keep = null;
  await skins.editor.color('blue');
  ends.resolve({ refused: GONE });
  await over;
  m.did();
  skins.editor.goBack();
  await tick();
  assert.deepEqual([m.did(), m.words()], [['closed s1', 'flush', 'back from bit s1'], []]);
  // The same step isn't sent beside “Use it” either, which has it. A newer one is.
  for (const since of [false, true]) {
    skins.begin('s1', { for: 'bit' });
    skins.does = { keep: async () => ({ refused: GONE }), use: () => new Promise(() => {}) };
    await skins.editor.color('red');
    skins.editor.use();
    if (since) await skins.editor.color('blue');
    m.did();
    skins.editor.goBack();
    assert.deepEqual(m.did().filter(what => what.startsWith('keep')), since ? ['keep bit s1: blue'] : []);
  }
});

test('sent once more when somebody leaves, what is said goes by that answer: kept, nothing to keep and why, or refused again', async t => {
  for (const [colored, why, answer, says] of [['red', undefined, { id: 's1', became: 'kept' }, []], ['red', undefined, { refused: GONE }, ['Sunset is lost.']],
    [null, 'colors', { id: 's1', became: 'empty' }, ['Too many colors in Sunset.']], [null, 'unchanged', { id: 's1', became: 'empty' }, []]]) {
    const m = start(t), { skins } = m;
    skins.begin('s1', { for: 'bit' });
    skins.does.keep = async () => ({ refused: GONE });
    await skins.editor.color(colored, { name: 'Sunset', why });
    skins.does.keep = async () => answer;
    m.did();
    skins.editor.goBack();
    await tick();
    assert.deepEqual([m.did()[0], m.words()], [`keep bit s1: ${colored}${why ? `, ${why}` : ''}`, says], JSON.stringify([why, answer]));
  }
  // The page was hidden, and that try is still under way when the next step is refused: that one is sent once more, too.
  const m = start(t), { skins } = m, late = Promise.withResolvers(), answers = [Promise.resolve({ refused: GONE }), late.promise, Promise.resolve({ refused: GONE }), Promise.resolve({ refused: GONE })];
  skins.begin('s1', { for: 'bit' });
  skins.does.keep = () => answers.shift();
  await skins.editor.color('red', { name: 'Sunset' });
  document.defaultView.dispatchEvent(new CustomEvent('pagehide'));
  await skins.editor.color('blue');
  m.did();
  skins.editor.goBack();
  late.resolve({ id: 's1', became: 'kept' });
  await tick();
  assert.deepEqual([m.did()[0], m.words()], ['keep bit s1: blue', ['Sunset is lost.']]);
});

test('for a drawing the same: only the newest step is sent once more, and one that the drafts try again themselves isn’t', async t => {
  const m = start(t), { drawings } = m;
  for (const [unsent, sent] of [[[{ id: 'd1', text: 'Full.' }], []], [[{ id: 'd1', text: null }], ['keep d1: blue']], [[], ['keep d1: blue']]]) {
    drawings.unsent = [];
    drawings.does.keep = null;
    drawings.begin('d1');
    await drawings.editor.color('red');
    drawings.does.keep = async () => ({ id: 'd1', became: 'refused', refused: FULL });
    drawings.unsent = unsent;
    await drawings.editor.color('blue');
    m.did();
    drawings.editor.goBack();
    await tick();
    assert.deepEqual(m.did().filter(what => what.startsWith('keep')), sent, JSON.stringify(unsent));
  }
});

test('a hidden page and one that goes away have it kept, and the editor stays; Escape and Undo from elsewhere are its too', t => {
  const m = start(t), { visits, skins } = m, hide = on => { document.hidden = on; document.dispatchEvent(new CustomEvent('visibilitychange')); };
  const v = skins.begin('s1', { for: 'bit' });
  t.after(() => { document.hidden = false; });
  skins.editor.hold('red');
  hide(true);
  assert.deepEqual([m.did(), visits.isOpen], [['keep bit s1: red', 'flush'], true]);
  hide(false);
  skins.editor.hold('blue');
  document.defaultView.dispatchEvent(new CustomEvent('pagehide'));
  assert.deepEqual([m.did(), visits.isOpen], [['keep bit s1: blue', 'flush'], true]);
  const editor = document.createElement('div'), keys = [];
  editor.className = 'companion-editor';
  editor.addEventListener('keydown', e => { keys.push(e.key); e.stopPropagation(); });
  v.el.append(editor);
  assert.equal(send(document.body, 'keydown', { key: 'z', metaKey: true }).defaultPrevented, true);
  assert.equal(send(document.body, 'keydown', { key: 'Escape' }).defaultPrevented, false, 'nobody leaves from elsewhere');
  assert.deepEqual([keys, visits.isOpen], [['z'], true]);
  escape();
  assert.deepEqual([visits.isOpen, m.did()], [false, ['closed s1', 'flush', 'back from bit s1']]);
  // Nothing listens any more.
  hide(true); hide(false);
  document.defaultView.dispatchEvent(new CustomEvent('pagehide'));
  assert.equal(send(document.body, 'keydown', { key: 'z', metaKey: true }).defaultPrevented, false);
  assert.deepEqual([m.did(), keys], [[], ['z']]);
});

// ---------- "Use it" ----------
test('“Use it”: the page that comes after it, or the editor with what was colored since', async t => {
  const m = start(t), { skins } = m;
  skins.begin('s1', { for: 'bit' });
  skins.does.use = async () => ({ id: 's2', became: 'as-new', from: 's1', text: 'New.', worn: true });
  await skins.editor.use();
  assert.deepEqual([m.did(), m.words(), m.visits.isOpen], [['use bit s1: as it was', 'through bit s2', 'closed s2', 'flush', 'page of bit s2'], ['New.'], false]);
  m.visits.notices()[0].close();
  // Colored after the press, while it was still being checked: told once more, behind it, with the reason if there was nothing to keep.
  skins.does = {};
  for (const [colored, why, told] of [['red', undefined, 'keep bit s1: red'], [null, 'colors', 'keep bit s1: null, colors']]) {
    skins.begin('s1', { for: 'bit' });
    const pressed = skins.editor.now();
    skins.editor.color(colored, { why });
    m.did();
    const over = skins.editor.use(pressed);
    assert.deepEqual(m.did(), ['use bit s1: as it was', told]);
    await over;
    assert.deepEqual([m.did(), m.words(), m.heard.at(-1), m.visits.isOpen], [['through bit s1'], ['bit s1 as it was then.'], 'bit s1 as it was then.', true]);
    skins.editor.goBack();
    assert.deepEqual([m.did(), m.words()], [['closed s1', 'flush', 'back from bit s1, used'], why ? ['Too many colors in Nova.'] : []]);
  }
});

test('“Use it” that was refused leaves the editor with the words, also when it went on as another one or has no id at all', async t => {
  const m = start(t), { skins } = m;
  for (const [answer, words, id] of [[{ refused: GONE }, ['It’s gone.'], 's1'], [{ id: 's1', became: 'kept', worn: false, refused: FULL }, ['Full.'], 's1'],
    [{ id: 's2', became: 'as-new', from: 's1', text: 'New.', worn: false, refused: FULL }, ['Full.', 'New.'], 's2']]) {
    skins.begin('s1', { for: 'bit' });
    skins.does.use = async () => answer;
    await skins.editor.use();
    assert.deepEqual([m.did(), m.words(), skins.open().id], [['use bit s1: as it was'], words, id]);
    // Pressed again it goes through, and the words go.
    skins.does.use = null;
    await skins.editor.use();
    assert.deepEqual([m.words(), m.visits.isOpen], [words.slice(1), false]);
  }
});

test('left while “Use it” is under way: no page and no focus, only what failed or went on as another one', async t => {
  for (const kind of ['drawings', 'skins']) for (const [answer, words] of [[{ id: 'x', became: 'kept' }, []], [{ id: 'x', became: 'kept', refused: FULL }, ['Full.']], [{ refused: GONE }, ['It’s gone.']], [{ id: 'y', became: 'as-new', from: 'x', text: 'New.' }, ['New.']]]) {
    const m = start(t), its = m[kind], ends = Promise.withResolvers(), called = `The ${kind === 'skins' ? 'skin' : 'source'} bit ${answer.id ?? 'x'}`;
    its.begin('x', { for: 'bit' });
    its.does.use = () => ends.promise;
    const over = its.editor.use();
    its.editor.goBack();
    m.did();
    ends.resolve(answer);
    await over;
    assert.deepEqual([m.did(), m.words()], [answer.refused ? [] : [`through bit ${answer.id}`], words.map(text => `${called}: ${text}`)], `${kind}, ${JSON.stringify(answer)}`);
  }
});

test('heard of under way: one that goes on as another one is told of once, with what came of “Use it”', async t => {
  const m = start(t), { skins } = m, ends = Promise.withResolvers();
  skins.begin('s1', { for: 'bit' });
  skins.does.use = () => ends.promise;
  const over = skins.editor.use();
  skins.editor.goBack();
  skins.begin('s1', { for: 'bit' });                           // (and opened again meanwhile)
  assert.equal(skins.heard({ id: 's2', for: 'bit', became: 'as-new', from: 's1', text: 'New.' }), true);
  assert.deepEqual([skins.open().id, m.words()], ['s2', []]);
  ends.resolve({ id: 's2', became: 'refused', refused: FULL });
  await over;
  assert.deepEqual(m.words(), ['The skin bit s2: Full.', 'The skin bit s2: New.']);
});

test('what could be lost is only said once “Use it” has been answered, and not when it has it', async t => {
  for (const [answer, since, words] of [[{ id: 's2', became: 'as-new', from: 's1', text: null }, false, []], [{ refused: GONE }, false, ['The skin bit s1: It’s gone.']],
    [{ id: 's1', became: 'kept' }, true, ['Too many colors in Sunset.']], [{ refused: GONE }, true, ['The skin bit s1: It’s gone.', 'Too many colors in Sunset.']]]) {
    const m = start(t), { skins } = m, ends = Promise.withResolvers();
    skins.begin('s1', { for: 'bit' });
    skins.does = { keep: async () => ({ refused: GONE }), use: () => ends.promise };
    await skins.editor.color('red', { name: 'Sunset' });
    const over = skins.editor.use();
    if (since) { skins.does.keep = null; skins.editor.color(null, { why: 'colors' }); }
    skins.editor.goBack();
    await tick();
    assert.deepEqual(m.words(), []);
    ends.resolve(answer);
    await over;
    assert.deepEqual(m.words(), words, JSON.stringify([answer, since]));
  }
});

// ---------- leaving from inside an answer ----------
test('left from inside an answer: it ends once, and no page opens after that', async t => {
  const m = start(t), { skins, visits } = m;
  // From what "Use it" came to.
  skins.begin('s1', { for: 'bit' });
  skins.does.through = () => visits.leave();
  await skins.editor.use();
  assert.deepEqual([m.did(), visits.isOpen, m.places.length], [['use bit s1: as it was', 'through bit s1', 'closed s1', 'flush'], false, 0]);
  // From the last step it tells then, and from the last one on the way out.
  for (const [way, go] of Object.entries({ used: () => skins.editor.use(), Back: WAYS.Back, Escape: WAYS.Escape, 'another page': WAYS['another page'] })) {
    skins.does = { keep(v, colored) { if (colored === 'last') visits.leave(); return Promise.resolve({ id: v.id, became: 'kept' }); }, use: async v => { skins.editor.hold('last'); return { id: v.id, became: 'kept' }; } };
    skins.begin('s1', { for: 'bit' });
    if (way !== 'used') skins.editor.hold('last');
    await go(m);
    assert.deepEqual([m.did().filter(what => /^(closed|page)/.test(what)), visits.isOpen, m.places.length], [['closed s1'], false, 0], way);
  }
  // From the words, and from the bar.
  skins.does = {};
  skins.begin('s1', { for: 'bit' });
  m.onRedraw = () => visits.leave();
  skins.heard({ id: 's2', for: 'bit', became: 'as-new', from: 's1', text: 'New.' });
  assert.deepEqual([m.did(), visits.isOpen, m.words()], [['closed s2', 'flush'], false, ['New.']]);
  m.onRedraw = null;
  skins.unsent = [{ id: 's1', for: 'bit', text: 'Full.' }];
  skins.begin('s1', { for: 'bit' });
  skins.unsent = [];
  skins.editor.kept = () => visits.leave();
  assert.equal(skins.heard({ id: 's1', for: 'bit', became: 'kept' }), true);
  assert.deepEqual([m.did(), visits.isOpen], [['closed s1', 'flush'], false]);
});

// ---------- closing ----------
test('closing: a stroke that is still held is taken over before it returns, and the editor stays', async t => {
  for (const kind of ['drawings', 'skins']) {
    const m = start(t), its = m[kind], sent = Promise.withResolvers();
    its.begin('x', { for: 'bit' });
    its.editor.hold('red');
    m.flushing = sent.promise;
    let over = false;
    const finished = m.visits.finish().then(why => { over = true; return why; });
    assert.deepEqual(m.did(), ['keep bit x: red', 'flush'], kind);
    await tick();
    assert.equal(over, false, 'it waits until that is sent');
    sent.resolve();
    assert.deepEqual([await finished, m.visits.isOpen, m.visits.unsaved(), m.words()], [null, true, false, []]);
  }
});

test('closing waits for “Use it” of both kinds, also of one that was left, and sends once more after it', async t => {
  const m = start(t), one = Promise.withResolvers(), two = Promise.withResolvers(), check = Promise.withResolvers();
  m.drawings.begin('d1');
  m.drawings.does.use = () => one.promise;
  m.drawings.editor.use();
  m.skins.begin('s1', { for: 'bit' });                         // (the first one is left with that)
  m.skins.does.use = () => two.promise;
  const { editor } = m.skins;
  editor.checking(check.promise.then(() => editor.use()));     // (still being checked)
  m.did();
  let over = false;
  assert.equal(m.visits.unsaved(), true);
  const finished = m.visits.finish().then(why => { over = true; return why; }), waits = async what => { await tick(); assert.deepEqual([over, m.visits.unsaved(), m.did().filter(did => did === 'flush').length], [false, true, 0], what); };
  assert.deepEqual(m.did(), ['flush']);
  await waits('for both');
  one.resolve({ id: 'd1', became: 'kept' });
  await waits('for the open one');
  check.resolve();
  await tick();
  assert.deepEqual([over, m.did()], [false, ['use bit s1: as it was']]);
  two.resolve({ id: 's1', became: 'kept' });
  assert.equal(await finished, null);
  assert.deepEqual([m.did().at(-1), m.visits.unsaved()], ['flush', false]);
});

test('closing hears of a picture that the companion’s editor cannot put in its draft', async t => {
  const { visits, drawings, skins } = start(t);
  drawings.begin('d1');
  drawings.editor.loss = () => 'Too many colors.';
  drawings.editor.goBack();
  assert.deepEqual([await visits.finish(), visits.unsaved(), visits.isOpen], ['Too many colors.', true, true]);
  assert.equal(visits.leave(), false, 'another page cannot close it');
  assert.equal(skins.begin('s1', { for: 'bit' }), null, 'another editor cannot replace it');
  assert.equal(drawings.open().id, 'd1');
  drawings.editor.loss = () => null;
  assert.deepEqual([await visits.finish(), visits.unsaved()], [null, false]);
  drawings.editor.goBack();
  assert.equal(visits.isOpen, false);
});

test('closing with a step that couldn’t be kept: why the window should stay, if nobody tries again', async t => {
  // Refused and tried again: the host hears of it from the drafts, and it stands above the menu.
  let m = start(t);
  m.drawings.begin('d1');
  m.drawings.does.keep = async v => { m.drawings.unsent = [{ id: v.id, text: 'Full.' }]; return { id: v.id, became: 'refused', refused: FULL }; };
  m.drawings.editor.hold('red');
  assert.deepEqual([await m.visits.finish(), m.words(), m.visits.isOpen], [null, ['Full.'], true]);
  // For good, with an answer that takes its time: it waits for that.
  m = start(t);
  m.skins.begin('s1', { for: 'bit' });
  m.skins.does.keep = () => new Promise(resolve => setTimeout(resolve, 20, { refused: GONE }));
  m.skins.editor.hold('red', { name: 'Sunset' });
  assert.deepEqual([await m.visits.finish(), m.visits.isOpen, m.visits.unsaved()], ['Sunset is lost.', true, true]);
  m.skins.does.keep = null;
  await m.skins.editor.color('blue');
  assert.deepEqual([await m.visits.finish(), m.visits.unsaved()], [null, false], 'the next one is kept');
  // With nothing to keep, and a reason.
  m.skins.editor.hold(null, { why: 'colors' });
  assert.equal(await m.visits.finish(), 'Too many colors in Sunset.');
  assert.equal(await m.visits.finish(), 'Too many colors in Sunset.', 'asked again');
  // Left right before that, and answered only now. What was said before the window closes isn't a reason any more.
  m = start(t);
  m.skins.does.keep = () => new Promise(resolve => setTimeout(resolve, 20, { refused: GONE }));
  m.skins.begin('s1', { for: 'bit' });
  m.skins.editor.hold('red', { name: 'Sunset' });
  m.drawings.begin('d1');
  assert.deepEqual([await m.visits.finish(), m.words()], ['Sunset is lost.', ['Sunset is lost.']]);
  assert.equal(await m.visits.finish(), null);
});

test('only the companion’s part of the menu brings this one: a page without the editor doesn’t load it', () => {
  const ui = new URL('../ui/', import.meta.url);
  const who = readdirSync(ui).filter(name => name.endsWith('.js') && /(?:from|import\()\s*'\.\/visits\.js'/.test(readFileSync(new URL(name, ui), 'utf8')));
  assert.deepEqual(who, ['drawing.js']);
});
