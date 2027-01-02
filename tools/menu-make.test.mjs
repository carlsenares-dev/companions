// Make your own (ui/menu/pages/make.js, make-yours.js, ui/menu/sample.js): what its pages offer in which host, in which order everything somebody made
// stands and that nothing in it moves, and the little example on the first page. The pages are read as the plain trees they are; what a click on them does
// with the real editor and what a browser keeps is tools/webkit/page-make.js.
//   node --test tools/menu-make.test.mjs
import './lib/pretend-page.mjs';                              // (first: the small pictures want a page while they load)
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
const { createPlace } = await import('../ui/menu/place.js'), { make } = await import('../ui/menu/pages/make.js'), { COLORS, FIGURE, FLAT } = await import('../ui/menu/sample.js');
const { PARTS } = await import('../ui/menu/css/index.js');
const { STRINGS, gap, sentences } = await import('../ui/strings.js'), { setLanguage } = await import('../engine/i18n.js'), { makeCompanion } = await import('../engine/companion.js'), { applySettings } = await import('../engine/settings.js');
const { encodePng, openSkin } = await import('../maker/skin/index.js'), { TEST_SKINS } = await import('./skin/test-skins.mjs');

const read = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const person = (id, design = read(id)) => { const me = makeCompanion(design, 4); applySettings(me, {}); return me; };
const MINE = 'my-000000000001', OTHER = 'my-000000000002', SKIN = 'my-000000000003', WALK = 'my-000000000004';
const ALL = { bit: person('bit'), clawd: person('clawd'), dog: person('dog'), [MINE]: person(MINE, { ...read('bit'), id: MINE, name: 'Pip', group: 'Yours' }) };
const EVERYTHING = { make: true, editor: true, skins: true, animations: true, apps: true, copy: true };

function* inside(tree) { yield tree; for (const child of tree?.children ?? []) yield* inside(child); }
const every = (tree, fits) => [...inside(tree)].filter(node => node?.props && fits(node.props, node)), control = (tree, key) => every(tree, props => props['data-focus'] === key)[0];
const textOf = tree => (typeof tree === 'string' ? tree : (tree?.children ?? []).map(textOf).join(''));
const tiles = tree => every(tree, ({ class: its }) => /(^| )tile( |$)/.test(its ?? '')), keys = tree => tiles(tree).map(({ props }) => props['data-focus']), names = tree => every(tree, ({ class: its }) => its === 'name').map(textOf);

const row = (kind, id, name, more = {}) => ({ kind, id, for: kind === 'companion' ? id : 'bit', name, isNew: false, isUnfinished: false, focus: `yours:${id}`, locked: null, look: null, picture: null, does: { open() {}, remove() {} }, ...more });
const gone = (kind, id, name) => ({ kind, id, for: kind === 'companion' ? id : 'bit', name, gone: { text: `${name} was deleted`, undo: { focus: `undo:${id}`, does() {} } } });
// A menu in a host that has these things, with what somebody made in it. at(step): that page, as a tree.
function menu({ has = EVERYTHING, companions = [], skins = [], animations = [], files = {}, begins = () => ({ full: null, make() {} }), copies = id => id !== MINE, deleted = null } = {}) {
  const place = createPlace(), its = { companions, skins, animations, on: ['bit'] }, went = [];
  const around = { onScreen: ({ design }) => ({ on: its.on.includes(design.id) }), maker: { canCopy: copies, copying: null, draw() {}, openPicture() {}, openCopy: (id, key) => went.push(['copy', id, key]) },
    mine: { files: () => ({ isOpening: false, tooMany: null, choose() {}, answers: [], problems: [], ...files }), theirs: () => ({ rows: its.companions, lines: [] }), deleted: () => deleted },
    ownSkins: { theirs: () => [{ rows: its.skins, lines: [] }], begins }, ownMoves: { theirs: () => [{ rows: its.animations, lines: [] }], begins } };
  const does = { place, has, around, runtime: { inspect: { all: ALL } }, onScreen: () => its.on, isHidden: () => false, isNarrow: () => false, notices: () => [], along() {}, redraw() {}, say() {}, lay() {}, pop() {}, fold() {}, back() {},
    turn: more => place.turn(more), goTo: key => went.push(['to', key]), openApps: () => went.push('apps'), into: (page, more) => { went.push([page, more]); place.into(page, more); } };
  place.go('make');
  return { its, went, place, does, now: () => make(place, does), at(step) { place.go('make'); if (step) place.into('make', { step }); return make(place, does); } };
}

test('two sentences one after the other have a space between them, but not after the marks of Japanese and Chinese, which bring theirs', t => {
  t.after(() => setLanguage('en'));
  assert.deepEqual([sentences('One.', 'Two?', 'Three.'), sentences(null, 'One.', false, '', 'Two.', undefined), sentences('Alone.'), sentences()], ['One. Two? Three.', 'One. Two.', 'Alone.', '']);
  assert.deepEqual([sentences('保存しました。', '本当に？', 'はい！', 'Bit.', 'どうぞ。'), gap('保存しました。'), gap('Saved.')], ['保存しました。本当に？はい！Bit. どうぞ。', '', ' ']);
  const asks = { files: { answers: [{ key: 'file:1', file: 'a.png', asked: 'スキンですか？', text: 'そう見えません。', buttons: [] }] } }, both = () => { const said = textOf(menu(asks).at()); return ['スキンですか？ そう', 'スキンですか？そう', 'A. B.', 'ア。イ。'].map(one => said.includes(one)); };
  setLanguage('en', {});
  assert.deepEqual(both().slice(0, 2), [false, true]);
  setLanguage('ja', { 'menu.made.worksWith': 'ア。', 'menu.made.stays': 'イ。' });
  assert.ok(both()[3]);
  setLanguage('de', { 'menu.made.worksWith': 'A.', 'menu.made.stays': 'B.' });
  assert.ok(both()[2]);
});

test('no page and no editor puts two texts beside each other with a space of its own between them', () => {
  const folder = path => readdirSync(new URL(path, import.meta.url), { withFileTypes: true }).flatMap(one => (one.isDirectory() ? folder(`${path}${one.name}/`) : one.name.endsWith('.js') ? [`${path}${one.name}`] : []));
  const joined = [/\), ' ', t\(/, /' ' \+ t\(/, /\$\{t\([^`]*?\)\} \$\{/], found = ['../ui/', '../maker/', '../desktop/app/'].flatMap(folder).filter(path => { const code = readFileSync(new URL(path, import.meta.url), 'utf8'); return joined.some(one => one.test(code)); });
  assert.deepEqual(found, []);
});

// ---------- what a host has ----------
test('each page leads only to what this host has', () => {
  const first = ['make:companion', 'make:skin', 'make:animation'], begins = ['made:color', 'made:choose', 'made:picture', 'made:app', 'make:copy', 'make:file'];
  for (const [what, without, ones, others] of [
    ['everything', {}, first, begins], ['no list of apps', { apps: false }, first, begins.filter(key => key !== 'made:app')], ['no copies', { copy: false }, first, begins.filter(key => key !== 'make:copy')],
    ['no skins', { skins: false }, ['make:companion', 'make:animation'], begins], ['no animations', { animations: false }, ['make:companion', 'make:skin'], begins],
    ['only files', { editor: false, skins: false, animations: false, apps: false, copy: false }, ['make:companion'], ['made:choose', 'make:file']]]) {
    const { at } = menu({ has: { ...EVERYTHING, ...without } });
    assert.deepEqual([keys(at()), keys(at({ name: 'new' }))], [['made:choose', ...ones], others], what);
  }
});

test('what a new companion can begin with stands in one row, or in two full ones', () => {
  const rows = without => every(menu({ has: { ...EVERYTHING, ...without } }).at({ name: 'new' }), ({ class: its }) => /^tiles /.test(its ?? '')).map(({ props, children }) => [props.class, children.length]);
  assert.deepEqual([rows({}), rows({ apps: false })], [[['tiles three', 6]], [['tiles five', 5]]]);
});

test('the page of an app’s icon asks which app only until one is picked', () => {
  const { does, at } = menu(), title = () => textOf(every(at({ name: 'apps' }), (props, node) => node.tag === 'h1')[0]);
  const titles = ['list', 'one', 'list'].map(step => { does.around.icons = { step }; return title(); });
  assert.deepEqual(titles, [STRINGS['apps.which'], STRINGS['make.app'], STRINGS['apps.which']]);
});

test('there is a way to “Yours” and to “Recently deleted” only while there is something, if only an Undo', () => {
  const ways = tree => ['make:yours', 'made:bin'].filter(key => control(tree, key)), pip = row('companion', MINE, 'Pip');
  assert.deepEqual(ways(menu().at()), []);
  assert.deepEqual(ways(menu({ companions: [pip] }).at()), ['make:yours']);
  assert.equal(textOf(control(menu({ companions: [pip] }).at(), 'make:yours')), `${STRINGS['looks.yours']}1`);
  // The last one was deleted there, and somebody went back: its Undo can be reached for as long as it's there.
  for (const kind of ['companion', 'skin', 'animation']) {
    const away = gone(kind, MINE, 'Pip'), here = menu({ [`${kind}s`]: [away] });
    assert.deepEqual([ways(here.at()), textOf(control(here.at(), 'make:yours'))], [['make:yours'], STRINGS['looks.yours']], `${kind}: without a number, as there is none`);
    here.its[`${kind}s`] = [{ ...away, gone: { ...away.gone, undo: null } }];
    assert.deepEqual(ways(here.at()), [], `${kind}: only words are left of it`);
  }
  assert.deepEqual(ways(menu({ deleted: { count: 2, rows: [] } }).at()), ['made:bin']);
  // Whoever misses one looks in “Yours” first.
  for (const companions of [[], [pip]]) {
    const here = menu({ companions, deleted: { count: 2, rows: [] } }), way = control(here.at({ name: 'yours' }), 'made:bin');
    assert.equal(textOf(way), `${STRINGS['make.bin']}2`);
    way.props.onclick();
    assert.deepEqual(here.went.at(-1), ['make', { step: { name: 'bin' } }]);
  }
  assert.equal(control(menu({ companions: [pip] }).at({ name: 'yours' }), 'made:bin'), undefined);
});

test('the first page goes on with the first that isn’t finished, unless a newer version of the app made it', () => {
  const opened = [], unfinished = (id, name, more) => row('companion', id, name, { isUnfinished: true, focus: `continue:${id}`, does: { open: key => opened.push(key) }, ...more });
  const tree = menu({ companions: [unfinished(MINE, 'Pip', { locked: 'Newer.' }), unfinished(OTHER, 'Pebble')] }).at(), go = every(tree, ({ class: its }) => /go-on/.test(its ?? ''));
  assert.deepEqual(go.map(textOf), [STRINGS['made.continue']]);
  go[0].props.onclick();
  assert.deepEqual(opened, [`continue:${OTHER}`]);
});

test('while something is asked about a file, that has the page’s one full button', () => {
  const full = tree => every(tree, ({ class: its }) => /(^| )primary( |$)/.test(its ?? '')).map(textOf), answer = { key: 'answer:1', file: 'Pip.png', text: 'It may be one.', isBusy: false };
  assert.deepEqual(full(menu().at()), [STRINGS['make.choose']]);
  assert.deepEqual(full(menu({ files: { answers: [{ ...answer, asked: null, buttons: [] }] } }).at()), [STRINGS['make.choose']]);
  assert.deepEqual(full(menu({ files: { answers: [{ ...answer, asked: 'Is it one?', buttons: [{ focus: 'answer:1:first', text: 'Yes', kind: 'primary', does() {} }] }] } }).at()), ['Yes']);
});

// ---------- for whom ----------
test('choosing whom to copy shows the skin that matched', () => {
  const here = menu();
  here.at({ name: 'who', kind: 'copy' });
  here.place.turn({ query: 'husky' });
  assert.match(textOf(control(here.now(), 'who:dog')), /Skin: Husky/);
});

test('who can be copied, or have one: those on the screen first, one that has no room says why and does nothing, and who comes later stands at the end', () => {
  const made = [], here = menu({ begins: id => (id === 'clawd' ? null : { full: id === 'dog' ? 'It has twelve already.' : null, make: key => made.push(key) }) });
  let tree = here.at({ name: 'who', kind: 'skin' });
  assert.deepEqual(keys(tree), ['who:bit', 'who:dog', `who:${MINE}`]);
  control(tree, 'who:dog').props.onclick(); control(tree, 'who:bit').props.onclick();
  assert.deepEqual([made, control(tree, 'who:dog').props.title, control(tree, 'who:dog').props['aria-disabled'], control(tree, 'who:bit').props['aria-disabled']], [['who:bit'], 'It has twelve already.', 'true', null]);
  here.its.on = ['dog'];
  assert.deepEqual(keys(here.now()), ['who:bit', 'who:dog', `who:${MINE}`], 'nothing moves while the page is open');
  ALL.fox = person('fox');
  try { assert.deepEqual(keys(here.now()), ['who:bit', 'who:dog', `who:${MINE}`, 'who:fox']); } finally { delete ALL.fox; }
  tree = here.at({ name: 'who', kind: 'copy' });
  assert.deepEqual(keys(tree), ['who:dog', 'who:bit', 'who:clawd'], 'opened anew: as it is now, and one of somebody’s own isn’t copied here');
  here.place.turn({ query: 'nobody at all' });
  assert.deepEqual([keys(here.now()), textOf(every(here.now(), props => props.class === 'nobody')[0].children[0])], [[], STRINGS['add.none']]);
  control(here.now(), 'showAll').props.onclick();
  assert.deepEqual([keys(here.now()), here.went.at(-1)], [['who:dog', 'who:bit', 'who:clawd'], ['to', 'find']], 'and one click brings all of them back, as on the other pages with a search');
});

test('each group has its heading, and one that stands alone has none: nobody is “the others” while nobody is on the screen', () => {
  const here = menu(), heads = tree => every(tree, (_, node) => node.tag === 'h2').map(textOf);
  assert.deepEqual(heads(here.at({ name: 'who', kind: 'copy' })), [STRINGS.onScreen, STRINGS['make.others']]);
  here.place.turn({ query: 'clawd' });
  assert.deepEqual([heads(here.now()), keys(here.now())], [[], ['who:clawd']]);
  here.its.on = [];
  const tree = here.at({ name: 'who', kind: 'copy' });
  assert.deepEqual([heads(tree), keys(tree).length], [[], 3]);
});

// ---------- everything somebody made ----------
test('“Yours” has all of it in one list, what isn’t finished first', () => {
  const tree = menu({ companions: [row('companion', MINE, 'Pip'), row('companion', OTHER, 'Pebble', { isUnfinished: true })], skins: [row('skin', SKIN, 'Sunset')], animations: [row('animation', WALK, 'Wave', { isUnfinished: true })] }).at({ name: 'yours' });
  const its = what => STRINGS['make.unfinished'].replace('{what}', STRINGS[what]);
  assert.deepEqual(names(tree), [`Pebble${its('make.companion')}`, `Wave${its('make.animation')}`, `Pip${STRINGS['make.companion']}`, `Sunset${STRINGS.skin}`]);
});

test('nothing in “Yours” moves while it’s open: not what is finished or begun meanwhile, not one that is deleted, and what comes stands at the end', () => {
  const here = menu({ companions: [row('companion', MINE, 'Pip'), row('companion', OTHER, 'Pebble', { isUnfinished: true })], skins: [row('skin', SKIN, 'Sunset')] }), order = () => names(here.now()).map(name => name.match(/^(Pip|Pebble|Sunset|Wave)/)[1]);
  here.at({ name: 'yours' });
  assert.deepEqual(order(), ['Pebble', 'Pip', 'Sunset']);
  here.its.companions = [row('companion', OTHER, 'Pebble'), row('companion', MINE, 'Pip', { isUnfinished: true })];
  assert.deepEqual(order(), ['Pebble', 'Pip', 'Sunset']);
  here.its.companions = [row('companion', OTHER, 'Pebble'), gone('companion', MINE, 'Pip')];
  assert.deepEqual([order(), textOf(control(here.now(), `undo:${MINE}`))], [['Pebble', 'Pip', 'Sunset'], STRINGS.undo]);
  assert.equal(every(control(here.now(), `undo:${MINE}`), ({ class: its }) => its === 'ic').length, 1, 'with its arrow, as everywhere');
  here.its.skins = [gone('skin', SKIN, 'Sunset')]; here.its.animations = [row('animation', WALK, 'Wave', { isUnfinished: true })];
  assert.deepEqual(order(), ['Pebble', 'Pip', 'Sunset', 'Wave']);
  here.its.companions = [row('companion', MINE, 'Pip'), row('companion', OTHER, 'Pebble')]; here.its.skins = [row('skin', SKIN, 'Sunset')];
  assert.deepEqual(order(), ['Pebble', 'Pip', 'Sunset', 'Wave'], 'brought back it’s in its place');
  here.at({ name: 'yours' });
  assert.deepEqual(order(), ['Wave', 'Pip', 'Pebble', 'Sunset'], 'opened anew');
});

test('two with the same id, a skin of one companion and one of another, are two', () => {
  const tree = menu({ skins: [row('skin', SKIN, 'Sunset'), row('skin', SKIN, 'Sunrise', { for: 'dog', focus: 'yours:other' })] }).at({ name: 'yours' });
  assert.deepEqual(names(tree), [`Sunset${STRINGS.skin}`, `Sunrise${STRINGS.skin}`]);
});

test('one without a page has its own picture where it has one, and the sign of a file where it has none', () => {
  const dot = document.createElement('span'), tree = menu({ skins: [row('color', SKIN, 'Pink', { noPage: true, picture: () => dot }), row('skin', WALK, 'Sunset', { noPage: true })] }).at({ name: 'yours' });
  const signs = every(tree, ({ class: its }) => its === 'sign');
  assert.deepEqual(signs.map(sign => sign.children.some(child => child?.kept === dot)), [true, false]);
  assert.deepEqual(signs.map(sign => every(sign, ({ class: its }) => its === 'ic').length), [0, 1]);
});

test('one that can’t be colored here leads to its companion’s page, and says why where a newer version made it', () => {
  const here = menu({ companions: [row('companion', MINE, 'Pip', { does: { remove() {} } })], animations: [row('animation', WALK, 'Wave', { locked: 'Newer.' })] }), tree = here.at({ name: 'yours' });
  for (const id of [MINE, WALK]) control(tree, `yours:${id}`).props.onclick();
  assert.deepEqual(here.went.slice(-2), [['one', { id: MINE, looks: 'made' }], ['one', { id: 'bit', tab: 'moves' }]]);
  assert.equal(control(tree, `yours:${WALK}`).props.title, 'Newer.');
});

test('“Save as a file” says before it’s clicked that what isn’t finished stays out of it, and no more than why where there is no file', () => {
  const says = (kind, more) => {
    const here = menu({ [`${kind}s`]: [row(kind, MINE, 'Pip', { does: { save() {}, remove() {} }, ...more })] }), laid = [];
    here.at({ name: 'yours' });
    here.does.lay = tree => laid.push(tree);
    here.place.pop = `more:${kind}${kind === 'companion' ? '' : ' bit'} ${MINE}`;
    here.now();
    const item = every(laid[0], ({ role }) => role === 'menuitem').find(one => textOf(one).startsWith(STRINGS['made.saveFile']));
    const hint = item.children.find(one => one.tag === 'small');
    assert.equal(item.props['aria-describedby'], hint?.props.id);
    return textOf(item);
  };
  const saved = STRINGS['made.saveFile'] + STRINGS['made.saveHolds'], changed = saved + ' ' + STRINGS['made.saveWithout'];
  for (const kind of ['companion', 'skin', 'animation']) assert.deepEqual([says(kind, { isUnfinished: true }), says(kind, {})], [changed, saved], kind);
  assert.equal(says('companion', { goesWithout: true }), changed, 'one of its skins');
  assert.equal(says('skin', { canSave: false }), STRINGS['made.saveFile'], 'it belongs to the companion');
  for (const more of [{ isUnfinished: true }, { goesWithout: true }]) assert.equal(says('companion', { ...more, noFile: 'From an icon.' }), STRINGS['made.saveFile']);
});

test('a long name in “Yours” breaks, and however much is said over the list, that scrolls by itself and the list keeps its height', () => {
  const here = menu({ companions: [gone('companion', MINE, 'W'.repeat(48)), row('companion', OTHER, 'M'.repeat(48))] }), { mine } = here.does.around;
  here.does.notices = () => [{ text: 'Not saved', close() {} }];
  here.does.around.mine = { ...mine, theirs: () => ({ ...mine.theirs(), lines: [{ key: 'undone', text: 'Something was deleted' }] }) };
  const [page] = every(here.at({ name: 'yours' }), ({ class: its }) => its === 'page'), parts = page.children.filter(node => node?.props).map(({ props }) => props.class);
  assert.deepEqual(parts, ['head', 'notices scroll', 'notes scroll', 'body scroll making'], 'they stand beside each other: the rules below ask for that');
  const rule = (name, selector) => { const line = PARTS[name].split('\n').find(one => one.startsWith(`${selector} {`)); assert.ok(line, `${name}.js: ${selector}`); return line.slice(selector.length); };
  assert.match(rule('make', '& :is(.whole, .gone) > .name, & .go-on'), /overflow-wrap: anywhere;/);
  assert.match(rule('frame', '& :is(.head, .stage) ~ :is(.notices, .notes)'), /flex: 0 1 auto;/);
  assert.match(rule('frame', '& :is(.head, .stage) ~ .body'), /min-height: var\(--body-least\);/);
  assert.match(rule('frame', '& .scroll'), /overflow-y: auto;/);
});

test('when the last one is gone the page says so', () => {
  const here = menu({ companions: [gone('companion', MINE, 'Pip')] });
  assert.deepEqual(names(here.at({ name: 'yours' })), ['Pip was deleted']);
  here.its.companions = [];
  assert.match(textOf(here.now()), new RegExp(STRINGS['editor.shape.empty']));
});

// ---------- the example ----------
test('the example’s flat skin is square for square the gardener of the checks', () => {
  const { width, height, data } = TEST_SKINS.gardener.draw(), wrong = [];
  assert.deepEqual([width, height, FLAT.length, new Set(FLAT.map(line => line.length)).size, FLAT[0].length], [64, 64, 64, 1, 64]);
  for (let r = 0; r < 64; r++) for (let c = 0; c < 64; c++) {
    const at = (r * 64 + c) * 4, is = data[at + 3] ? `#${[0, 1, 2].map(i => data[at + i].toString(16).padStart(2, '0')).join('')}` : null, says = FLAT[r][c] === '.' ? null : COLORS[FLAT[r][c]].toLowerCase();
    if (is !== says) wrong.push(`${c},${r}: ${says}, not ${is}`);
  }
  assert.deepEqual(wrong, []);
});
test('and the companion beside it is the one the app makes of that skin', async () => {
  const { design: { body } } = await openSkin(await encodePng(TEST_SKINS.gardener.draw())), { body: its } = FIGURE, colors = (rows, palette) => rows.map(line => [...line].map(letter => (letter === '.' ? null : palette[letter]?.toLowerCase())));
  assert.deepEqual(colors(its.art, its.palette), colors(body.art, body.palette));
  assert.deepEqual([its.arms.row, its.arms.width, its.arms.length, its.legs.cols, its.legs.width, its.legs.length], [body.arms.row, body.arms.width, body.arms.length, body.legs.cols, body.legs.width, body.legs.length]);
  for (const part of ['art', 'artR']) assert.deepEqual(colors(its.arms[part], its.palette), colors(body.arms[part], body.palette), part);
  assert.deepEqual(its.legs.art.map(leg => colors(leg, its.palette)), body.legs.art.map(leg => colors(leg, body.palette)));
});
