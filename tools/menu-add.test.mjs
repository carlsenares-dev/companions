// Add companions (ui/menu/pages/add.js): who is new, who was never on the screen and who was before (known.js), in which order they stand,
// what the search finds, and what each of ours is (`kind` in its design). The page is read as the plain tree it is.
//   node --test tools/menu-add.test.mjs
import './lib/pretend-page.mjs';                              // (first: the small pictures want a page while they load)
import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
const { createPlace } = await import('../ui/menu/place.js'), { createKnown } = await import('../ui/menu/known.js'), { add, fresh, kindsOf, shownOf } = await import('../ui/menu/pages/add.js');
const { makeCompanion } = await import('../engine/companion.js'), { applySettings } = await import('../engine/settings.js'), { setLanguage } = await import('../engine/i18n.js');
const { GROUP_ORDER } = await import('../ui/groups.js'), { search } = await import('../ui/search.js');

const read = path => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
const IDS = read('companions/index.json'), DESIGNS = Object.fromEntries(IDS.map(id => [id, read(`companions/${id}/design.json`)]));
const MINE = 'my-000000000001';
const person = (id, design = DESIGNS[id]) => { const me = makeCompanion(design, 4); applySettings(me, {}); return me; };
const EVERYBODY = Object.fromEntries(IDS.map(id => [id, person(id)]));
const mine = () => person(MINE, { ...DESIGNS.bit, id: MINE, name: 'Pip', group: 'Yours', kind: undefined, about: '' });

// A computer with these companions, who is on its screen, and what is saved on it. open(): the menu is there, as after a start of the app,
// which writes down at once whom it has known (atOnce). A website doesn't: visitor(), further down.
function computer({ all = { ...EVERYBODY }, on = ['bit'], saved = {}, atOnce = true } = {}) {
  const store = new Map(Object.entries(saved)), at = { all, on: [...on] };
  return {
    at, store, list: key => JSON.parse(store.get(`panel.${key}`)),
    open() {
      const runtime = { inspect: { get all() { return at.all; } }, getCompanions: () => Object.keys(at.all), getPreference: (key, fallback = null) => store.get(key) ?? fallback, setPreference: (key, value) => { store.set(key, value); } };
      const place = createPlace(), known = createKnown(runtime, { atOnce }), did = [];
      const does = { place, runtime, known, onScreen: () => at.on, isHidden: () => false, isNarrow: () => false, notices: () => [], around: { onScreen: me => ({ on: at.on.includes(me.design.id) }) },
        put(id, on) { at.on = on ? [...at.on, id] : at.on.filter(one => one !== id); draw(); }, companion(id, looks) { did.push(id); place.into('one', { id, ...(looks && { looks }) }); draw(); }, turn(more) { place.turn(more); draw(); }, goTo: key => did.push(key), along() {}, redraw() {}, back() {} };
      const draw = () => known.note(at.on, place.page === 'one' ? place.id : null);
      draw();
      const go = (...where) => { place.go(...where); draw(); };
      const titles = () => shownOf(place, does).parts.map(({ title }) => title), part = key => shownOf(place, does).parts.find(one => one.key === key)?.ids ?? null, kind = key => kindsOf(place, does).find(one => one.key === key)?.ids ?? null;
      return { place, does, did, go, back() { place.back(); draw(); }, titles, part, kind, fresh: () => fresh(place, does), tree: () => add(place, does), find(query) { place.turn({ query }); return shownOf(place, does).parts.flatMap(({ ids }) => ids); } };
    },
  };
}
function* inside(tree) { yield tree; for (const child of tree.children ?? []) yield* inside(child); }
const every = (tree, fits) => [...inside(tree)].filter(node => node.props && fits(node.props, node)), control = (tree, key) => every(tree, props => props['data-focus'] === key)[0];
const textOf = tree => (typeof tree === 'string' ? tree : (tree.children ?? []).map(textOf).join(''));
const without = (...ids) => Object.fromEntries(Object.entries(EVERYBODY).filter(([id]) => !ids.includes(id)));

// ---------- who is new ----------
test('the first time this menu is there nobody is new, whatever was saved before', () => {
  for (const saved of [{}, { 'companion.dog': '{"skin":"gold"}', 'panel.theme': 'dark', onScreen: '["bit","dog"]' }, { 'panel.known': 'nonsense' }, { 'panel.known': '{"dog":true}' }, { 'panel.known': 'null' }]) {
    const here = computer({ saved }), menu = here.open();
    assert.deepEqual(menu.fresh(), [], JSON.stringify(saved));
    assert.equal(here.list('known').length, IDS.length);
    assert.deepEqual(here.open().fresh(), [], 'nor the next time');
  }
});

test('one that comes later is new until its page was opened or it was put on the screen, also after the menu was closed', () => {
  const here = computer({ all: without('dog', 'cat', 'fox') });
  here.open();
  here.at.all = { ...EVERYBODY };
  assert.deepEqual(here.open().fresh(), ['dog', 'cat', 'fox']);
  const menu = here.open();
  menu.go('add');
  assert.deepEqual(menu.fresh(), ['dog', 'cat', 'fox'], 'to have seen the page isn’t enough');
  menu.does.companion('dog');
  assert.deepEqual(menu.fresh(), ['cat', 'fox']);
  menu.does.put('cat', true);
  menu.does.put('cat', false);
  assert.deepEqual([menu.fresh(), here.open().fresh()], [['fox'], ['fox']]);
});

test('one that goes for a while and comes back isn’t new, and an empty list means what it says', () => {
  const here = computer();
  here.open();
  here.at.all = without('dog');
  here.open().does.put('cat', true);
  here.at.all = { ...EVERYBODY };
  assert.deepEqual(here.open().fresh(), []);
  assert.equal(computer({ on: [], saved: { 'panel.known': '[]' } }).open().fresh().length, IDS.length);
});

test('one of a person’s own is never new and never “never used”, and no list has it', () => {
  const here = computer();
  here.open();
  here.at.all = { ...EVERYBODY, [MINE]: mine() };
  const menu = here.open();
  menu.go('add');
  assert.deepEqual([menu.fresh(), menu.kind('new'), menu.kind('never').includes(MINE), menu.kind('group:Yours')], [[], null, false, [MINE]]);
  menu.does.put(MINE, true);
  menu.does.companion(MINE);
  assert.ok(!here.list('known').includes(MINE) && !here.list('used').includes(MINE));
});

// ---------- who was used ----------
test('without a list those are used who are on the screen or have something set', () => {
  const here = computer({ on: ['bit', 'clawd'], saved: { 'companion.dog': '{"skin":"gold"}' } }), menu = here.open();
  assert.deepEqual(here.list('used').sort(), ['bit', 'clawd', 'dog']);
  menu.go('add');
  assert.deepEqual(menu.kind('before'), ['dog']);
  assert.equal(menu.kind('never').length, IDS.length - 3);
  // (From then on the list says it: something that is only set doesn't make one used.)
  here.store.set('companion.cat', '{"skin":"gold"}');
  assert.deepEqual(here.open().does.known.isUsed('cat'), false);
});

test('whoever was on the screen once is used for good', () => {
  const here = computer(), menu = here.open();
  menu.does.put('dog', true);
  menu.does.put('dog', false);
  const later = here.open();
  later.go('add');
  assert.deepEqual([later.kind('before'), later.kind('never').includes('dog')], [['dog'], false]);
});

test('only texts count in older lists, and drawing the menu again never grows them', () => {
  const old = '["dog",{},["cat"],null,1,false,"bit"]', here = computer({ saved: { 'panel.known': old, 'panel.used': old } });
  const menu = here.open(), { set } = here.store;
  let writes = 0;
  here.store.set = function (...what) { writes++; return set.apply(this, what); };
  for (let i = 0; i < 6; i++) menu.does.known.note(['bit']);
  assert.equal(writes, 0);
  for (const list of ['known', 'used']) assert.deepEqual(here.list(list), ['dog', 'bit']);
  here.store.set('panel.used', '["cat",{}]');
  menu.does.known.note(['bit']);
  assert.deepEqual(here.list('used'), ['cat', 'dog', 'bit'], 'also what another window wrote since');
  assert.ok(here.open().does.known.isUsed('cat'));
});

test('what is in the lists is written only when it changes', () => {
  const here = computer(), menu = here.open();
  let writes = 0;
  const { set } = here.store;
  here.store.set = function (...what) { writes++; return set.apply(this, what); };
  menu.go('add'); menu.go('settings'); menu.does.companion('bit');
  assert.equal(writes, 0);
  menu.does.put('dog', true);
  assert.equal(writes, 1, 'used, and known already');
});

// ---------- what is written, and when ----------
// Somebody on a website, which keeps nothing before they have changed something (known.js).
const visitor = (how = {}) => computer({ ...how, atOnce: false });
const lists = here => [...here.store.keys()].filter(key => key.startsWith('panel.'));

test('whoever only looks around on a website leaves nothing behind', () => {
  const here = visitor({ on: ['bit', 'clawd'] }), menu = here.open();
  menu.go('add'); menu.find('dog'); menu.does.companion('dog'); menu.back(); menu.go('settings'); menu.go('one', { id: 'cat' }); menu.go('everyone');
  assert.deepEqual([...here.store.keys()], []);
  assert.deepEqual([menu.fresh(), menu.does.known.isUsed('bit'), menu.does.known.isUsed('dog')], [[], true, false], 'the menu knows it all the same');
});

test('for whoever comes again without having changed anything nobody is new, also in a later version', () => {
  const here = visitor({ all: without('dog', 'cat') });
  here.open().go('add');
  here.at.all = { ...EVERYBODY };
  const menu = here.open();
  menu.go('add');
  assert.deepEqual([menu.fresh(), menu.kind('new'), lists(here)], [[], null, []]);
});

test('with the first change both lists are written, as they are by then', () => {
  const here = visitor({ all: without('dog', 'cat'), on: ['bit', 'clawd'] }), menu = here.open();
  menu.does.put('fox', true);
  menu.does.put('clawd', false);
  assert.deepEqual(lists(here), [], 'who comes and goes some other way is no change in the menu');
  menu.does.known.keep();
  assert.deepEqual([here.list('known').length, here.list('used').sort()], [IDS.length - 2, ['bit', 'clawd', 'fox']], 'also one that has gone again');
  menu.does.put('tux', true);
  assert.ok(here.list('used').includes('tux'), 'and from then on they follow');
  here.at.all = { ...EVERYBODY };
  const later = here.open();
  assert.deepEqual(later.fresh(), ['dog', 'cat'], 'who comes later is new now');
  later.does.companion('dog');
  assert.deepEqual([later.fresh(), here.list('known').includes('dog'), here.open().fresh()], [['cat'], true, ['cat']]);
});

test('a second change writes nothing more, and what is there already is never written over', () => {
  const here = visitor({ saved: { 'panel.known': '["bit"]' } }), menu = here.open();
  menu.does.known.keep();
  assert.deepEqual([here.list('known'), here.list('used')], [['bit'], ['bit']]);
  const set = here.store.set;
  let writes = 0;
  here.store.set = function (...what) { writes++; return set.apply(this, what); };
  menu.does.known.keep();
  assert.equal(writes, 0);
});

test('what one window has seen stays, also when another one writes its lists first', () => {
  const here = visitor(), one = here.open(), other = here.open();
  other.does.put('dog', true);
  other.does.put('dog', false);
  one.does.known.keep();                                       // (something was changed there, and that one knows nothing of the dog)
  assert.ok(!here.list('used').includes('dog'));
  other.go('add');
  assert.deepEqual([other.kind('never').includes('dog'), here.list('used').includes('dog')], [false, true]);
});

test('whom somebody has opened isn’t new again while nothing can be written, and is written as soon as that goes', () => {
  const here = computer({ all: without('dog', 'cat') });
  here.open();
  here.at.all = { ...EVERYBODY };
  const menu = here.open(), { store } = here;
  store.set = () => store;                                     // (storage that takes nothing, and says nothing)
  menu.does.companion('dog');
  menu.back(); menu.go('add');
  assert.deepEqual([menu.fresh(), here.list('known').includes('dog')], [['cat'], false]);
  delete store.set;
  menu.go('everyone');
  assert.deepEqual([menu.fresh(), here.list('known').includes('dog'), here.open().fresh()], [['cat'], true, ['cat']]);
});

test('the app writes them at once, so whoever never changed anything also sees who is new in a later version', () => {
  const here = computer({ all: without('dog') });
  here.open();
  assert.deepEqual(lists(here).sort(), ['panel.known', 'panel.used']);
  here.at.all = { ...EVERYBODY };
  assert.deepEqual(here.open().fresh(), ['dog']);
});

// ---------- in which order ----------
test('the kinds: All, New, Never used, Used before, then the groups that have somebody, one’s own first', () => {
  const here = computer({ all: without('dog'), saved: { 'companion.cat': '{}' } });
  here.open();
  here.at.all = { ...EVERYBODY, [MINE]: mine() };
  const menu = here.open(), names = () => kindsOf(menu.place, menu.does).map(({ title }) => title);
  menu.go('add');
  assert.deepEqual(names(), ['All', 'New', 'Never used', 'Used before', 'Yours', 'Originals', 'Animals', 'Monsters', 'Objects', 'Holidays', 'Apps', 'Mascots', 'Classics', 'Myths']);
  assert.deepEqual(menu.titles(), ['New', 'Yours', 'Originals', 'Animals', 'Monsters', 'Objects', 'Holidays', 'Apps', 'Mascots', 'Classics', 'Myths']);
  const first = computer().open();
  first.go('add');
  assert.deepEqual(kindsOf(first.place, first.does).slice(0, 3).map(({ title }) => title), ['All', 'Never used', 'Originals']);
});

test('everybody is there once, a new one among the new and not in its group as well', () => {
  const here = computer({ all: without('dog', 'tux') });
  here.open();
  here.at.all = { ...EVERYBODY, stranger: person('stranger', { ...DESIGNS.bit, id: 'stranger', group: undefined }) };
  const menu = here.open();
  menu.go('add');
  const ids = shownOf(menu.place, menu.does).parts.flatMap(part => part.ids);
  assert.deepEqual([...ids].sort(), Object.keys(here.at.all).sort());
  assert.deepEqual(menu.part('new'), ['dog', 'tux', 'stranger']);
  menu.place.turn({ kind: 'group:Critters' });
  assert.ok(menu.part('group:Critters').includes('dog'), 'its group alone has it');
  menu.does.companion('stranger');
  menu.go('add');
  assert.deepEqual(menu.part('group:Others'), ['stranger'], 'one without a group is there, too');
});

test('whoever is switched on or off stays where it is until the page is left', () => {
  const here = computer({ all: without('dog'), saved: { 'companion.cat': '{}' } });
  here.open();
  here.at.all = { ...EVERYBODY };
  const menu = here.open();
  menu.go('add');
  const all = () => ['new', 'never', 'before'].map(kind => menu.kind(kind)), before = all();
  for (const id of ['dog', 'cat', 'spark']) menu.does.put(id, true);
  menu.does.put('bit', false);
  assert.deepEqual(all(), before);
  assert.equal(menu.fresh().length, 0, 'the side bar says at once that there is nobody new');
  menu.does.companion('fox');
  menu.back();
  assert.deepEqual(all(), before, 'nor does anybody move when Back leads here');
  menu.go('add');
  assert.deepEqual([menu.kind('new'), menu.kind('before'), menu.kind('never').includes('spark')], [null, ['bit'], false]);
});

test('a kind that is gone by now is no empty page: everybody is there', () => {
  const here = computer({ all: { ...EVERYBODY, [MINE]: mine() } }), menu = here.open();
  menu.go('add', { kind: 'group:Yours' });
  assert.deepEqual(menu.part('group:Yours'), [MINE]);
  delete here.at.all[MINE];
  assert.equal(shownOf(menu.place, menu.does).chosen.key, 'all');
  assert.ok(menu.titles().length > 5);
});

// ---------- the search ----------
test('the search finds a name, what one is, its group and what is said about it, whoever has it in the name first', () => {
  const menu = computer().open();
  menu.go('add', { kind: 'group:Apps' });
  assert.equal(menu.find('  Barley ')[0], 'dog', 'in everybody, not only in the kind that was chosen');
  const crabs = menu.find('crab');
  for (const id of ['clawd', 'ferris', 'hermit-crab']) assert.ok(crabs.includes(id), id);
  assert.ok(['cheshire-cat', 'cat'].every(id => menu.find('cat').includes(id)) && menu.find('cat')[0] === 'cheshire-cat');
  assert.deepEqual([...menu.find('myths')].sort(), IDS.filter(id => DESIGNS[id].group === 'Mythology').sort());
  assert.ok(menu.find('hedgehog').includes('hedgehog') && menu.find('sea god')[0] === 'poseidon' && menu.find('linux peng').includes('tux'));
  assert.ok(menu.find('barley dog').includes('dog'), 'a word of each');
  assert.ok(!menu.find('mal').includes('dog'), 'not in the middle of a word (Animals)');
  assert.equal(new Set(menu.find('god')).size, menu.find('god').length, 'nobody twice');
  menu.place.turn({ kind: 'all' });
  assert.deepEqual([menu.find('   ').length, shownOf(menu.place, menu.does).chosen?.key], [IDS.length, 'all'], 'only spaces are no search');
});

test('in another language it finds that one’s words and the English ones', t => {
  t.after(() => setLanguage('en'));
  setLanguage('de', { 'companion.dog.name': 'Gerste', 'companion.dog.kind': 'Hund', 'companion.dog.about': 'Wirft gern Bälle.', 'group.Critters': 'Tiere', 'companion.dracula.kind': 'Blutsauger' });
  const menu = computer().open();
  menu.go('add');
  for (const query of ['gerste', 'barley', 'hund', 'dog', 'bälle', 'red ball', 'tiere', 'animals', 'gerste hund', 'barley dog']) assert.ok(menu.find(query).includes('dog'), query);
  for (const query of ['blutsauger', 'vampire']) assert.ok(menu.find(query).includes('dracula'), query);     // (nothing else about him says it)
  setLanguage('ja', { 'companion.tux.kind': '皇帝ペンギン' });
  assert.ok(menu.find('ペンギン').includes('tux'), 'without spaces between words, anywhere');
});

test('the picture and switch say what matched, including a skin or something it can wear', t => {
  t.after(() => setLanguage('en'));
  const menu = computer().open();
  menu.go('add');
  function reason(query, id) {
    assert.ok(menu.find(query).includes(id), query);
    const tree = menu.tree(), pick = control(tree, `add:${id}`), put = control(tree, `put:${id}`), ref = put.props['aria-describedby'];
    assert.ok(ref && pick.props['aria-describedby'] === ref, query);
    const [hint] = every(tree, props => props.id === ref);
    assert.equal(hint.tag, 'small');
    return textOf(hint);
  }
  assert.equal(reason('Neptune', 'poseidon'), 'Skin: Neptune');
  assert.equal(reason('Poseidon Nept', 'poseidon'), 'Skin: Neptune');
  assert.equal(reason('earthquakes', 'poseidon'), 'Found in the description');
  assert.equal(reason('hoodie', 'clawd'), 'Clothes: Hoodie');
  assert.ok(!menu.find('hoodie').includes('poseidon'));
  assert.equal(reason('fedora', 'poseidon'), 'Hat: Fedora');
  setLanguage('de', { 'skin.poseidon.neptune': 'Neptun der Römer', 'menu.skin': 'Haut', 'hat.fedora': 'Filzhut' });
  for (const query of ['römer', 'neptune']) assert.equal(reason(query, 'poseidon'), 'Haut: Neptun der Römer');
  assert.equal(reason('filzhut', 'poseidon'), 'Hat: Filzhut');
});

test('one that was found by a hat, by clothes or by a skin has those open on its page; by its name or a tile of a kind it’s as it was left', () => {
  const menu = computer().open(), opened = (query, id) => { menu.go('add'); menu.find(query); control(menu.tree(), `add:${id}`).props.onclick(); const { page, looks } = menu.place; assert.deepEqual([page, menu.place.id], ['one', id]); return looks; };
  assert.deepEqual([opened('fedora', 'poseidon'), opened('hoodie', 'clawd'), opened('neptune', 'poseidon'), opened('poseidon', 'poseidon'), opened('', 'clawd')], ['hat', 'clothes', 'skin', 'skin', 'skin']);
  menu.go('one', { id: 'clawd', looks: 'hat' });
  menu.place.into('add');
  menu.find('clawd');
  control(menu.tree(), 'add:clawd').props.onclick();
  assert.equal(menu.place.looks, 'hat');
});

test('the search finds one by a skin that only it has, in the menu’s language and in English', t => {
  t.after(() => setLanguage('en'));
  const menu = computer().open();
  menu.go('add');
  assert.ok(menu.find('husky').includes('dog') && menu.find('neptune').includes('poseidon'));
  setLanguage('de', { 'skin.poseidon.neptune': 'Neptun der Römer' });
  for (const query of ['römer', 'neptune']) assert.ok(menu.find(query).includes('poseidon'), query);
});

// The page shows them as pictures with their names: a list of them in words would only be another place that can go out of date.
test('no description lists the skins', () => {
  for (const id of IDS) assert.doesNotMatch(DESIGNS[id].about, /\b(?:own (?:outfits|skins|looks|coats|colors|typefaces)|(?:outfits|skins) of (?:his|her|its|their) own)\b/i, id);
});

test('nobody found: it says so, and one press shows everybody again', () => {
  const menu = computer().open();
  menu.go('add', { kind: 'group:Apps' });
  assert.deepEqual(menu.find('qqqq'), []);
  const tree = menu.tree();
  assert.equal(textOf(every(tree, props => props.class === 'nobody')[0]), 'Nobody foundShow all');
  assert.equal(every(tree, props => props['aria-pressed'] === 'true').length, 0, 'no kind is chosen while somebody searches');
  control(tree, 'showAll').props.onclick();
  assert.deepEqual([menu.place.query, menu.place.kind, menu.did.at(-1)], ['', 'all', 'find']);
  assert.equal(control(menu.tree(), 'showAll'), undefined);
});

// ---------- the page ----------
test('each has a picture that leads to its page and a switch, and both say whose they are', () => {
  const menu = computer().open();
  menu.go('add');
  const tree = menu.tree(), [picks, switches] = ['add:', 'put:'].map(start => every(tree, props => String(props['data-focus']).startsWith(start)));
  assert.deepEqual([picks.length, switches.length], [IDS.length, IDS.length]);
  assert.deepEqual([control(tree, 'add:ferris').props['aria-label'], control(tree, 'add:snowman').props['aria-label']], ['Ferris, crab', 'Snowman']);
  assert.deepEqual([control(tree, 'put:bit').props['aria-checked'], control(tree, 'put:dog').props['aria-checked']], ['true', 'false']);
  const named = tree => ['aria-label', 'title'].map(what => control(tree, 'put:dog').props[what]), before = named(tree);
  control(tree, 'put:dog').props.onclick({ stopPropagation() {} });
  assert.equal(control(menu.tree(), 'put:dog').props['aria-checked'], 'true');
  assert.deepEqual([before, named(menu.tree())], [['On screen: Barley', 'Put Barley on screen'], ['On screen: Barley', 'Take Barley off screen']], 'the switch keeps its name, and its title says what a click does');
  control(tree, 'add:dog').props.onclick();
  assert.deepEqual([menu.did, menu.place.page, menu.place.id], [['dog'], 'one', 'dog']);
  const keys = every(tree, props => props['data-focus']).map(node => node.props['data-focus']);
  assert.equal(new Set(keys).size, keys.length, 'no two controls are called the same');
});

test('the Tab key stops once at the kinds, and in each part at its first picture and that one’s switch', () => {
  const menu = computer().open();
  menu.go('add');
  const tree = menu.tree(), stops = every(tree, (props, node) => ['button', 'input'].includes(node.tag) && props.tabindex !== '-1').map(node => node.props['data-focus']);
  const firsts = shownOf(menu.place, menu.does).parts.flatMap(({ ids: [id] }) => [`add:${id}`, `put:${id}`]);
  assert.deepEqual(stops, ['find', 'kind:all', ...firsts]);
});

// ---------- what each is ----------
// Their names say it. (Everybody else has a kind: a new one gets it with its design, or comes in here.)
const SAY_IT = ['yoyo', 'santa', 'elf', 'easter-bunny', 'snowman', 'gingerbread', 'excel', 'word', 'teams', 'gopher', 'duck', 'dino', 'lisp-alien', 'cheshire-cat', 'frankenstein', 'mona-lisa', 'nota-bot', 'midas', 'unicorn'];
const NAMES_IN_THEM = /^(USB|Irish|Christmas|the Scream)\b/;
test('every companion says what it is: in a word or two, in lower case, and not what its name says already', () => {
  for (const id of IDS) {
    const { kind, name, group } = DESIGNS[id];
    if (SAY_IT.includes(id)) { assert.equal(kind, undefined, `${id}: its name says it`); continue; }
    assert.ok(typeof kind === 'string' && kind === kind.trim() && kind.length >= 3 && kind.length <= 18 && kind.split(' ').length <= 3, `${id}: ${kind}`);
    assert.ok(kind === kind.toLowerCase() || NAMES_IN_THEM.test(kind), `${id}: ${kind} in lower case`);
    assert.doesNotMatch(kind, /^(a|an)\b|[.,!]/i, id);
    assert.notEqual(kind.toLowerCase(), name.toLowerCase(), id);
    assert.ok(GROUP_ORDER.includes(group), `${id}: ${group}`);
  }
  assert.ok(search(Object.values(EVERYBODY), 'browser').named.some(me => me.design.id === 'chrome'));
});
