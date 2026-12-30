// How a companion does by itself what somebody makes an animation of (maker/editor/itself.js), and what the menu gives the editor for it
// (itselfOf in ui/menu/own-moves.js): which moves there are, which come first, and what a click, a key and a late answer do. On a page without
// a browser, with a picture that says what it's told. The real one, and how it looks: tools/webkit/play-itself.js and page-itself.js.
//   node --test tools/play-itself.test.mjs
import { click, on, openPage, press } from './lib/pretend-page.mjs';   // (first: it sets up a page without a browser)
import { designs, live } from './lib/live.mjs';
import { drawing, marked } from './lib/drawn-sources.mjs';
import { everyMoment } from './lib/made-plays.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { TEST_SKINS } from './skin/test-skins.mjs';

Object.assign(globalThis, { devicePixelRatio: 2, matchMedia: () => Object.assign(new EventTarget(), { matches: false }), ResizeObserver: class { observe() {} unobserve() {} disconnect() {} },
  getComputedStyle: () => ({ direction: 'ltr', getPropertyValue: () => '' }) });
const { createItself, fewOf } = await import('../maker/editor/itself.js'), { textsWith } = await import('../maker/editor/kit.js'), { itselfOf } = await import('../ui/menu/own-moves.js');
const { movesOf } = await import('../ui/menu/pages/moves-list.js'), { STRINGS } = await import('../ui/strings.js'), { applyPlan } = await import('../engine/plans.js');
const { withoutPlays } = await import('../engine/lay-plays.js'), { withPlays } = await import('../engine/plays.js'), { build } = await import('../maker/plans/free.js'), { encodePng, openSkin } = await import('../maker/skin/index.js');

const MADE = 'my-000000000001', PLAYER = 'my-000000000002', keysOf = rows => rows.map(({ id, key }) => `${id}:${key}`), rowsOf = groups => groups.flatMap(({ rows }) => rows);
const text = (key, vars = {}) => STRINGS[key].replace(/\{(\w+)\}/g, (_, name) => vars[name]);

// ---------- what the menu gives for it ----------
test('it has the moves of the companion’s own tab, and none that somebody made for it', async t => {
  const rows = ['BBBBBBBB', 'BBBBBBBB', 'BKBBBBKB', 'BBBWWBBB', 'BBBWWBBB', 'BBBBBBBB', '.DD..DD.', '.DD..DD.'];
  const source = everyMoment(drawing(rows, { kind: 'legs', legs: marked([1, 6, 2, 7], [5, 6, 6, 7]), eyes: marked([1, 2, 1, 2], [6, 2, 6, 2]) }));
  const { design: player } = await openSkin(await encodePng(TEST_SKINS.gardener.draw()), { confirmed: true }), who = ['ares', 'ghost', 'bit'], world = await live(who, { options: { companions: ['bit'] } }), { runtime } = world;
  t.after(() => world.close());
  await runtime.addDesign(withPlays({ ...build(source, { name: 'Pebble' }).design, id: MADE }));
  await runtime.addDesign(applyPlan({ ...player, id: PLAYER, name: 'Nova' }));
  const asked = [], ctx = { scene() {}, asWorn: (id, design) => ({ id, design }), runtime, animations: { byItself(id, one) { asked.push(one); return { design: withoutPlays(runtime.inspect.all[id].design), why: null }; } } };
  for (const id of [...who, MADE, PLAYER]) {
    const its = itselfOf(ctx, id), me = runtime.inspect.all[id];
    assert.ok(its, `${id}: ${!!me}`);
    const groups = its.moves(), list = keysOf(rowsOf(groups));
    assert.deepEqual(list, keysOf(rowsOf(movesOf(runtime, me))), id);
    assert.ok(its.isReady() && list.length > 15 && !list.some(key => key.startsWith(`${id}.`)), `${id}: ${list.length}`);
    assert.deepEqual([its.wants().id, its.wants().design.plays ?? []], [id, []], 'what is to be seen has none of them, either');
  }
  assert.ok(asked.length && asked.every(one => one === null), 'it is always asked for without any');
  const of = id => rowsOf(itselfOf(ctx, id).moves()).map(({ label }) => label);
  assert.ok(of('ares').includes('Spear thrust') && of(PLAYER).includes('Builds bridge'));
  // The first six: those of the moment, in their order, then the others.
  const ares = itselfOf(ctx, 'ares').moves(), first = moment => fewOf(ares, moment).map(({ label }) => label), attacks = ares.find(({ key }) => key === 'attacks').rows.map(({ label }) => label), all = rowsOf(ares).map(({ label }) => label);
  assert.deepEqual([first('fight'), first('attack')], [attacks.slice(0, 6), attacks.slice(0, 6)]);
  assert.equal(first('fight')[0], 'Spear thrust');
  assert.deepEqual(first(null), all.slice(0, 6), 'without a moment in the order of the list');
  const sleep = ares.find(({ key }) => key === 'sleep').rows.map(({ label }) => label);
  assert.deepEqual(first('sleep'), [...sleep, ...all.filter(one => !sleep.includes(one))].slice(0, 6));
  for (const { moments } of ares) for (const moment of moments) assert.equal(new Set(first(moment)).size, 6, moment);

  // Where nothing alive can be shown, or it's gone, there is nothing to give.
  assert.deepEqual([itselfOf({ ...ctx, scene: null }, 'ares'), itselfOf({ ...ctx, asWorn: null }, 'ares'), itselfOf(ctx, 'nobody')], [null, null, null]);
  let isGone = false;
  const its = itselfOf({ ...ctx, animations: { byItself: () => ({ design: isGone ? null : designs.ares }) } }, 'ares');
  isGone = true;
  assert.deepEqual([its.moves(), its.wants()], [[], null]);
});

// ---------- the list and its picture ----------
const row = (id, label = id) => ({ id, key: id, label }), settle = () => new Promise(done => setTimeout(done));
const GROUPS = [{ key: 'walk', title: 'Movement', moments: ['walk'], rows: [row('walk')] }, { key: 'sleep', title: 'Sleep', moments: ['sleep'], rows: [row('nap')] }, { key: 'travel', title: 'Travel', moments: ['travel'], rows: [] },
  { key: 'free', title: 'Free time', moments: ['idle'], rows: ['a', 'b', 'c', 'dangle'].map(one => row(one)) }, { key: 'attacks', title: 'Attacks', moments: ['fight'], rows: [row('bite'), row('claw')] }];

// An editor with one place for it. scenes: every picture that was made: what it was told, `state` for what it says, `answer` for the move that plays.
// back: null where another button is the way back.
function open(t, { moment = 'fight', groups = GROUPS, ready = true, id = 'bat', wants = true, back = 'Back to yours' } = {}) {
  const page = openPage(), element = document.createElement('div'), under = document.createElement('div'), into = document.createElement('div'), paper = document.createElement('button'), scenes = [], covers = [], keys = [], readying = {};
  paper.dataset.focus = 'paper';
  page.body.append(element); element.append(paper, into); into.append(under);
  element.addEventListener('keydown', event => { keys.push(event.key); });
  const its = { id, isReady: () => ready, ready: () => new Promise((done, fail) => Object.assign(readying, { done() { ready = true; done(); }, fail })), moves: () => groups, wants: () => (wants ? { scene: 'close', cast: [{ id, design: designs.bat, settings: {} }] } : null),
    scene(place, { onState }) {
      const told = [], plays = [], scene = { told, plays, get gone() { return told.at(-1) === 'destroy'; }, state: (state, missing = []) => onState({ state, missing }) };
      scenes.push(scene);
      return { dress() {}, points() {}, show(what) { told.push(what ? 'show' : 'nothing'); }, rest(is) { told.push(is ? 'rest' : 'awake'); }, halt() { told.push('halt'); plays.at(-1)?.answer({ played: false, reason: 'replaced' }); }, retry() { told.push('retry'); }, destroy() { told.push('destroy'); plays.at(-1)?.answer({ played: false, reason: 'paused' }); }, shows: () => true,
        play(who, key) { told.push(`play ${key}`); return new Promise(answer => plays.push({ who, key, answer })); } };
    } };
  const itself = createItself({ t: (key, vars) => textsWith()(key, { name: 'Bat', ...vars }), its, moment: () => moment, element });
  itself.at({ key: 'itself', under, into, back, covers(is) { covers.push(is); } });
  t.after(() => itself.destroy());
  const at = name => page.find(`[data-focus="${name}"]`), list = () => page.find('.ed-itself-list'), move = () => page.find('.ed-itself-move');
  return { ...page, itself, scenes, covers, keys, element, paper, readying, at, click: name => click(at(name)), key(name) { at(name).focus(); press(at(name), 'Enter'); }, names: () => page.all('.ed-itself-moves b').map(el => el.textContent),
    // Which of the two is seen, what stands under the picture, and what stands in its place.
    seen: () => (!page.find('.ed-itself') ? 'none' : list().inert ? 'move' : 'list'), said: () => [page.find('.ed-itself-line b').textContent, page.find('.ed-itself-line p').textContent], instead: () => { const el = page.find('.ed-itself-instead'); return el.hidden ? null : el.textContent; }, move };
}

test('the button opens the first six, “All” all of them in their groups, those of the moment first, and nothing alive is made before a click on one', t => {
  const it = open(t);
  assert.deepEqual([it.at('itself').textContent, it.seen(), it.itself.isOpen], [text('editor.itself', { name: 'Bat' }), 'none', false]);
  it.key('itself');
  assert.deepEqual([it.seen(), it.names(), it.covers, it.focus()], ['list', ['bite', 'claw', 'walk', 'nap', 'a', 'b'], [true], 'itself:bite:bite'], 'the keyboard goes along');
  press(on(), 'ArrowRight'); assert.equal(it.focus(), 'itself:claw:claw', 'and the arrows go along them');
  assert.equal(it.at('itself:all').textContent, 'All 8');
  it.key('itself:all');
  assert.deepEqual([it.names(), it.all('h3').map(el => el.textContent), it.focus(), it.at('itself:all').hidden], [['bite', 'claw', 'walk', 'nap', 'a', 'b', 'c', 'dangle'], ['Attacks', 'Movement', 'Sleep', 'Free time'], 'itself:bite:bite', true]);
  assert.equal(it.scenes.length, 0);
  it.key('itself:back');
  assert.deepEqual([it.seen(), it.covers, it.focus(), it.scenes.length], ['none', [true, false], 'itself', 0]);
  it.key('itself'); assert.equal(it.names().length, 6, 'the next time it begins with six again');
});

test('“All” goes on from the six: what the moment is about first, the others as in the list, and without a moment all of them as in the list', t => {
  const titles = groups => groups.map(({ title }) => title);
  for (const [moment, first] of [['fight', ['Attacks', 'Movement', 'Sleep', 'Free time']], ['idle', ['Free time', 'Movement', 'Sleep', 'Attacks']], [null, ['Movement', 'Sleep', 'Free time', 'Attacks']]]) {
    const it = open(t, { moment }); it.click('itself');
    const six = it.names(); it.click('itself:all');
    assert.deepEqual([it.all('h3').map(el => el.textContent), it.names().slice(0, 6)], [first, six], String(moment));
  }
  assert.deepEqual(titles(GROUPS), ['Movement', 'Sleep', 'Travel', 'Free time', 'Attacks'], 'the menu’s own list stays as it is');
});

test('all of them may have more room than the card; the six and a move that plays never do', t => {
  const it = open(t), isLarge = () => it.find('.ed-itself').classList.contains('ed-all');
  it.click('itself'); const seen = [isLarge()];
  for (const name of ['itself:all', 'itself:a:a', 'itself:other', 'itself:back', 'itself']) { it.click(name); seen.push(it.find('.ed-itself') ? isLarge() : null); }
  assert.deepEqual(seen, [false, true, false, true, null, false]);
});

test('where another button is the way back there is none here, and that one puts the keyboard on the button that opened it', async t => {
  const it = open(t, { back: null, moment: null }), foot = () => it.find('.ed-itself-foot').hidden;
  it.key('itself');
  assert.deepEqual([it.at('itself:back'), foot(), it.focus()], [null, false, 'itself:walk:walk']);
  it.key('itself:all'); assert.equal(foot(), true, 'nothing is under all of them');
  it.key('itself:c:c'); assert.deepEqual([foot(), it.at('itself:other').hidden], [false, false]);
  it.paper.focus(); it.itself.close(true);
  assert.deepEqual([it.seen(), it.focus(), it.covers], ['none', 'itself', [true, false]]);
  it.key('itself'); press(on(), 'Escape');
  assert.deepEqual([it.seen(), it.focus()], ['none', 'itself'], 'Escape as ever');
  // While the moves are on their way the keyboard is in there all the same, so Escape works, and then it's on the first of them.
  const slow = open(t, { back: null, ready: false }); slow.key('itself');
  assert.equal(on(), slow.find('.ed-itself'));
  slow.readying.done(); await settle(); assert.equal(slow.focus(), 'itself:bite:bite');
});

test('with six or fewer there is no “All”, and without any no button', t => {
  const it = open(t, { groups: GROUPS.slice(0, 4) }); it.click('itself');
  assert.deepEqual([it.names().length, it.at('itself:all').hidden], [6, true]);
  assert.equal(open(t, { groups: [{ ...GROUPS[2] }] }).at('itself'), null);
});

test('the first click makes the picture and waits for the companion; of two the last one counts; “Again” begins anew', async t => {
  const it = open(t); it.key('itself'); it.key('itself:bite:bite');
  assert.deepEqual([it.seen(), it.said(), it.scenes.length, it.focus()], ['move', ['bite', ''], 1, 'itself:again']);
  const [scene] = it.scenes;
  scene.state('loading');
  assert.deepEqual(scene.plays, [], 'nobody is there yet');
  it.key('itself:other'); assert.deepEqual([it.seen(), it.focus()], ['list', 'itself:bite:bite']);
  it.key('itself:claw:claw'); assert.deepEqual([scene.plays, it.said()], [[], ['claw', '']]);
  scene.state('shown');
  assert.deepEqual([scene.plays.map(({ who, key }) => [who, key]), it.scenes.length], [[['bat', 'claw']], 1]);
  it.key('itself:again');
  assert.deepEqual([scene.told.slice(-2), it.focus()], [['halt', 'play claw'], 'itself:again']);
  await settle(); assert.deepEqual([it.said(), it.instead()], [['claw', ''], null], 'the one that was ended says nothing');
  scene.plays.at(-1).answer({ played: true, reason: null }); await settle();
  assert.deepEqual([it.seen(), it.said()], ['move', ['claw', '']], 'when it’s over it stays there');
});

test('“Another one” ends it and has the list as it was left; there the picture rests', async t => {
  const it = open(t); it.key('itself'); it.key('itself:all');
  it.find('.ed-itself-moves').scrollTop = 40;
  const tile = it.at('itself:c:c'); it.key('itself:c:c');
  const [scene] = it.scenes; scene.state('shown');
  it.key('itself:other');
  assert.deepEqual([scene.told.slice(-2), it.seen(), it.names().length, it.find('.ed-itself-moves').scrollTop, it.focus(), it.at('itself:c:c') === tile], [['halt', 'rest'], 'list', 8, 40, 'itself:c:c', true]);
  it.key('itself:bite:bite');
  assert.deepEqual([scene.told.slice(-3), it.scenes.length], [['awake', 'halt', 'play bite'], 1], 'the same picture goes on');
  await settle(); assert.deepEqual(it.said(), ['bite', '']);
});

test('one that can’t be played has its name there and why, in the menu’s words, and can be tried again', async t => {
  const it = open(t); it.key('itself'); it.key('itself:bite:bite');
  const [scene] = it.scenes; scene.state('shown');
  for (const [reason, words] of [['partner', 'moves.needsOther'], ['room', 'showFailed'], ['nothing', 'showFailed'], ['unknown', 'showFailed'], ['elsewhere', 'moves.noPreview']]) {
    scene.plays.at(-1).answer({ played: false, reason }); await settle();
    assert.deepEqual([it.said(), it.instead()], [['bite', text(words)], 'bite'], reason);
    if (reason === 'elsewhere') continue;
    it.key('itself:again');
    assert.deepEqual([it.said(), it.instead(), scene.told.at(-1)], [['bite', ''], null, 'play bite']);
  }
});

test('one that needs more of a screen is in the list with “No preview”, and nothing is made for it', t => {
  const it = open(t, { moment: 'idle' }); it.click('itself');
  assert.equal(it.at('itself:dangle:dangle').textContent, `dangle${text('moves.noPreview')}`);
  it.click('itself:dangle:dangle');
  assert.deepEqual([it.scenes.length, it.said(), it.instead(), it.at('itself:again').getAttribute('aria-disabled')], [0, ['dangle', text('moves.noPreview')], 'dangle', 'true']);
  it.click('itself:again'); assert.equal(it.scenes.length, 0);
  it.click('itself:other'); it.click('itself:a:a');
  assert.deepEqual([it.scenes.length, it.at('itself:again').getAttribute('aria-disabled'), it.said()], [1, null, ['a', '']]);
});

test('Escape closes it before it does anything else, from the list and from a move, and the picture is gone', async t => {
  const it = open(t); it.paper.focus();
  assert.equal(press(it.paper, 'Escape').defaultPrevented, false);
  it.itself.close(); it.at('itself').click();                  // (as in WebKit, where a click on a button doesn't take the keyboard)
  assert.deepEqual([it.seen(), it.focus()], ['list', 'paper'], 'the keyboard stays on the paper');
  assert.equal(press(it.paper, 'Escape').defaultPrevented, true);
  assert.deepEqual([it.seen(), it.focus(), it.keys], ['none', 'paper', ['Escape']], 'nobody else heard that one');
  it.at('itself').click(); it.at('itself:claw:claw').click();
  const [scene] = it.scenes; scene.state('shown');
  assert.equal(press(it.paper, 'b').defaultPrevented, false, 'every other key is the editor’s');
  press(it.paper, 'Escape'); await settle();
  assert.deepEqual([it.seen(), scene.gone, it.focus(), it.covers.at(-1), it.keys], ['none', true, 'paper', false, ['Escape', 'b']]);
  assert.equal(press(it.paper, 'Escape').defaultPrevented, false, 'the next one is the editor’s again');
});

test('what is answered after the end does nothing, whether it was closed while the picture was on its way or the editor is gone', async t => {
  for (const ends of [it => it.key('itself:back'), it => it.itself.destroy()]) {
    const it = open(t); it.key('itself'); it.key('itself:bite:bite');
    const [scene] = it.scenes; ends(it);
    scene.state('shown'); await settle();
    assert.deepEqual([scene.plays, scene.gone, it.seen(), it.scenes.length], [[], true, 'none', 1]);
  }
});

test('when nobody comes it says so in the end, and one that comes later is there for another try', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const it = open(t); it.key('itself'); it.key('itself:bite:bite');
  const [scene] = it.scenes;
  t.mock.timers.tick(1000); assert.deepEqual([it.said(), it.instead()], [['bite', text('loading')], null]);
  document.hidden = true; t.mock.timers.tick(20000); assert.equal(it.instead(), null, 'a window that nobody sees brings nothing, and that says nothing');
  document.hidden = false; t.mock.timers.tick(20000); assert.deepEqual([it.said(), it.instead()], [['bite', text('showFailed')], 'bite']);
  scene.state('shown'); assert.deepEqual(scene.plays, [], 'it doesn’t begin by itself then');
  it.key('itself:again'); assert.deepEqual([scene.plays.map(({ key }) => key), it.said(), it.instead()], [['bite'], ['bite', ''], null]);
});

test('a companion that isn’t let in, one that is gone, and a picture that was lost', async t => {
  const out = open(t); out.key('itself'); out.key('itself:bite:bite'); out.scenes[0].state('shown', ['bat']);
  assert.deepEqual([out.said(), out.scenes[0].plays], [['bite', text('showFailed')], []]);
  const gone = open(t, { wants: false }); gone.key('itself'); gone.key('itself:bite:bite');
  assert.deepEqual([gone.said(), gone.scenes.length], [['bite', text('showFailed')], 0]);
  const lost = open(t); lost.key('itself'); lost.key('itself:bite:bite');
  const [scene] = lost.scenes; scene.state('shown');
  // (Put away in the middle: there is nothing to say about that. Lost: there is.)
  scene.plays.at(-1).answer({ played: false, reason: 'paused' }); await settle(); assert.deepEqual([lost.said(), lost.instead()], [['bite', ''], null]);
  lost.key('itself:again'); scene.plays.at(-1).answer({ played: false, reason: 'paused' }); scene.state('loading'); await settle();
  assert.deepEqual([lost.said(), lost.instead()], [['bite', text('showFailed')], 'bite']);
  lost.key('itself:again'); assert.equal(scene.plays.length, 2); scene.state('shown'); assert.equal(scene.plays.length, 3, 'another try waits for the next one');
});

test('moves that are still on their way: “Loading…”, then the list, or that they didn’t come', async t => {
  const it = open(t, { ready: false }); it.key('itself');
  assert.deepEqual([it.names(), it.find('.ed-itself-moves p').textContent, it.focus()], [[], text('loading'), 'itself:back']);
  it.readying.done(); await settle(); assert.deepEqual([it.names().length, it.focus()], [6, 'itself:back']);
  const never = open(t, { ready: false }); t.mock.method(console, 'error', () => {}); never.key('itself');
  never.readying.fail(new Error('offline')); await settle(); assert.equal(never.find('.ed-itself-moves p').textContent, text('moves.failed'));
  const closed = open(t, { ready: false }); closed.key('itself'); closed.key('itself:back'); closed.readying.done(); await settle(); assert.equal(closed.seen(), 'none');
});
