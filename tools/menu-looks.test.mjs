// The tab Looks of a companion's page (ui/menu/pages/one.js, looks.js and the looks-….js beside it), read as the plain tree it is: a list of
// kinds that says what is worn, and the one that is open; every choice is there once and can be reached, what is tried on is never saved, and
// what somebody made is where it belongs.
//   node --test tools/menu-looks.test.mjs
import { openPage } from './lib/pretend-page.mjs';            // (first: the small pictures want a page while they load)
import { readFileSync } from 'node:fs';
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
const { createPlace } = await import('../ui/menu/place.js'), { one } = await import('../ui/menu/pages/one.js'), { kindOf } = await import('../ui/menu/pages/looks.js'), { besides, isAtSize } = await import('../ui/menu/pages/looks-size.js'), { draw } = await import('../ui/menu/tree.js');
const { COLORS, LOOK_CSS } = await import('../ui/menu/css/look.js');
const { STRINGS } = await import('../ui/strings.js');
const { env } = await import('../engine/core.js'), { makeCompanion, drawCompanion } = await import('../engine/companion.js'), { applySettings } = await import('../engine/settings.js'), { SKINS, skinsFor } = await import('../engine/skins.js'), { OUTFITS, wardrobe } = await import('../engine/outfits.js');

mock.timers.enable({ apis: ['setTimeout'] });
const read = path => JSON.parse(readFileSync(new URL(`../companions/${path}`, import.meta.url), 'utf8')), IDS = read('index.json');
const design = id => read(`${id}/design.json`), all = Object.fromEntries(IDS.map(id => { const me = makeCompanion(design(id), 4); applySettings(me, {}); return [id, me]; }));
const MINE = 'my-000000000001';
// (Ours go by their own ways only. So one with a parachute is one that a person made, without a way of its own.)
const FLYER = 'my-000000000009', { travel: _, ...noWays } = design('clawd').moves;
applySettings(all[FLYER] = makeCompanion({ ...design('clawd'), id: FLYER, moves: noWays }, 4), {});

// A companion's page. more: what differs from a host that has everything.
function begin(id = 'bit', more = {}) {
  const place = createPlace(), at = { on: ['bit'], dots: 'dots', own: null, edit: null, copy: null, mine: null, stopped: null, about: null, isWide: true, ...more }, did = [], says = {};
  const does = {
    place, runtime: { inspect: { all: at.all ?? all }, getCompanion: () => ({ activity: null }), getOptions: () => ({ activity: 'normal' }), isReady: () => false, ready: () => new Promise(() => {}) }, look: { get dots() { return at.dots; }, density: 'comfortable' }, has: { copy: true },
    around: { onScreen: me => ({ on: at.on.includes(me.design.id), waits: false }), aboutScreen: () => at.stopped, ownSkins: at.own && { about: () => at.own }, mine: at.mine,
      maker: { edit: () => at.edit, about: () => at.about, copyButton: () => at.copy } },
    isHidden: () => false, isNarrow: () => false, isWide: () => at.isWide, turn: more => place.turn(more), onScreen: () => at.on, unfinished: () => new Set(), notices: () => [], room: () => 700, isPlaying: () => false,
    set: (id, partial, words, how) => did.push(['set', id, partial, words, how]), put: (id, to) => did.push(['put', id, to]), tryOn(what) { did.push(['try', what]); place.trying = what; }, shows(what) { says.picture = what; },
    fold: key => place.fold(key), tab: tab => place.turn({ tab }), redraw: () => did.push(['redraw']), along() {}, play() {}, say() {}, hold() {}, back() {}, canUndoOf: () => false,
  };
  place.go('one', { id });
  // (tree('hat') is the page with its hats open.)
  return { place, at, does, did, tree(kind) { if (kind) place.turn({ looks: kind }); return one(place, does); }, picture() { one(place, does); return says.picture; } };
}
function* inside(tree) { yield tree; for (const child of tree.children ?? []) yield* inside(child); }
const every = (tree, fits) => [...inside(tree)].filter(node => node.props && fits(node.props, node)), isClass = name => props => String(props.class ?? '').split(' ').includes(name);
const textOf = tree => (typeof tree === 'string' ? tree : (tree.children ?? []).map(textOf).join('')), by = (tree, key) => every(tree, props => props['data-focus'] === key)[0] ?? null;
const keys = (tree, kind) => every(tree, props => String(props['data-focus'] ?? '').startsWith(`${kind}:`)).map(node => node.props['data-focus'].slice(kind.length + 1));
const list = tree => every(tree, isClass('of-looks'))[0], kinds = tree => Object.fromEntries(list(tree).children.map(one => [one.props['data-focus'].slice(5), textOf(every(one, (_, node) => node.tag === 'small')[0])]));
const openOf = tree => list(tree).children.filter(one => one.props['aria-selected'] === 'true').map(one => one.props['data-focus'].slice(5)), heads = tree => every(tree, (_, node) => node.tag === 'h3').map(textOf);
const target = { matches: () => true, querySelector: () => null, closest: () => null };                              // (an element with the keyboard's focus that shows)

test('all of our companions, plain colors as dots or as pictures: every skin, hat and piece of clothing is there once, None first', () => {
  for (const id of IDS) for (const dots of ['dots', 'pictures']) {
    const it = begin(id, { dots }), { design } = all[id], where = `${id}, ${dots}`, those = Object.keys(kinds(it.tree()));
    assert.deepEqual(keys(it.tree('skin'), 'skin').toSorted(), skinsFor(design).toSorted(), where);
    for (const [kind, slot, has] of [['hat', 'head', OUTFITS.head], ['clothes', 'body', wardrobe(design, 'body')]]) {
      assert.equal(those.includes(kind), !!design.outfits?.includes(slot), `${where}: ${kind}`);
      if (those.includes(kind)) assert.deepEqual(keys(it.tree(kind), kind), ['none', ...Object.keys(has).filter(key => key !== 'none')], `${where}: ${kind}`);
    }
    for (const kind of those) {
      const tree = it.tree(kind), focus = every(tree, props => 'data-focus' in props).map(node => node.props['data-focus']);
      assert.deepEqual(openOf(tree), [kind], where);
      assert.equal(new Set(focus).size, focus.length, `${where}, ${kind}: a key is there twice`);
      for (const row of every(tree, props => props.role === 'group' && (isClass('figures')(props) || isClass('marks')(props)))) assert.equal(row.children.filter(one => one.props?.tabindex === '0').length, 1, `${where}, ${kind}: one stop for the Tab key`);
    }
  }
});

// ---------- the list ----------
test('the list says of every kind what is worn, and beside it is only the one that is open', () => {
  const it = begin(FLYER);
  assert.deepEqual(kinds(it.tree()), { skin: 'Original', hat: 'None', clothes: 'None', size: STRINGS['looks.sameSize'], parachute: STRINGS['looks.sameSkin'] });
  applySettings(all[FLYER], { skin: 'gold', outfit: { head: 'crown', body: 'cape' }, size: 2, parachute: { color: 'blue', pattern: 'stripes' } });
  try {
    const said = kinds(it.tree());
    assert.deepEqual([said.skin, said.hat, said.clothes, said.size !== STRINGS['looks.sameSize'], said.parachute.startsWith('Blue, ')], ['Gold', 'Crown', 'Hero cape', true, true]);
    for (const one of list(it.tree()).children) assert.equal(one.props['aria-label'], `${textOf(one.children[0])}: ${said[one.props['data-focus'].slice(5)]}`);
  } finally { applySettings(all[FLYER], {}); }
  for (const [kind, its, others] of [['skin', 'skin', ['hat', 'clothes', 'chute']], ['hat', 'hat', ['skin', 'clothes', 'chute']], ['clothes', 'clothes', ['skin', 'hat', 'chute']], ['parachute', 'chute', ['skin', 'hat', 'clothes']]]) {
    const tree = it.tree(kind);
    assert.ok(keys(tree, its).length > 5, kind);
    for (const other of others) assert.deepEqual(keys(tree, other), [], `${other} while ${kind} is open`);
    assert.equal(every(tree, isClass('slider')).length, 0, kind);
  }
  assert.ok(by(it.tree('size'), 'size'));
});

test('what is tried on is seen in the big picture, and the list goes on saying what is worn', () => {
  const it = begin(FLYER), worn = kinds(it.tree());
  for (const [kind, key] of [['skin', 'skin:gold'], ['hat', 'hat:crown'], ['clothes', 'clothes:cape'], ['parachute', 'chute:gold']]) {
    by(it.tree(kind), key).props.onpointerenter({ currentTarget: target });
    assert.ok(it.place.trying, key);
    assert.deepEqual(kinds(it.tree()), worn, key);
    it.does.tryOn(null);
  }
});

test('the list is as wide as the longest that can stand there, so that it stays where it is whatever is chosen', () => {
  const it = begin(FLYER), room = tree => list(tree).children.map(one => every(one, (_, node) => node.tag === 'small')[0].props['data-all']), before = room(it.tree());
  applySettings(all[FLYER], { skin: 'gold', outfit: { head: 'crown', body: 'cape' }, size: -1, parachute: { pattern: 'stripes' } });
  try {
    assert.deepEqual(room(it.tree()), before);
    for (const [i, now] of Object.values(kinds(it.tree())).entries()) assert.ok(before[i].split('\n').includes(now), now);
  } finally { applySettings(all[FLYER], {}); }
});

test('it’s one stop for the Tab key, upright beside what is open and lying above it where there is no room, and says so', () => {
  for (const [isWide, way] of [[true, 'vertical'], [false, 'horizontal']]) {
    const it = begin(FLYER, { isWide }), tree = it.tree('hat'), { props, children } = list(tree), [panel] = every(tree, props => props.role === 'tabpanel' && isClass('kind')(props));
    assert.deepEqual([props.role, props['aria-label'], props['aria-orientation'], children.map(one => one.props.role + one.props.tabindex)], ['tablist', STRINGS.looks, way, ['tab-1', 'tab0', 'tab-1', 'tab-1', 'tab-1']]);
    assert.equal(panel.props['aria-label'], STRINGS.hat, 'what is open has its name');
  }
});

test('a press opens a kind; the same one is open at the next companion, and where that hasn’t got it Skin is', () => {
  const it = begin('clawd'), bare = IDS.find(id => !all[id].design.outfits?.includes('body')), go = id => { it.place.go('one', { id }); return openOf(it.tree()); };
  by(it.tree(), 'kind:clothes').props.onclick();
  assert.deepEqual([openOf(it.tree()), go('bit').length, go('chrome').length], [['clothes'], 1, 1]);
  assert.deepEqual([go(bare), kinds(it.tree()).clothes, keys(it.tree(), 'skin').length > 5], [['skin'], undefined, true]);
  assert.deepEqual(go('clawd'), ['clothes'], 'and it’s open again where there are some');
  it.place.go('one', { id: FLYER }); it.place.turn({ looks: 'parachute' });
  assert.deepEqual(openOf(it.tree()), ['parachute']);
  applySettings(all[FLYER], { does: { parachute: false } });
  try { assert.deepEqual([openOf(it.tree()), kinds(it.tree()).parachute], [['skin'], undefined], 'the kind that was open can go, too'); } finally { applySettings(all[FLYER], {}); }
});

test('a hat, clothes and a parachute’s pattern that are chosen and aren’t there: the list says so, nothing is marked or drawn as if they were on, and others can be chosen', () => {
  const id = FLYER, words = STRINGS['looks.notHere'], KINDS = [['skin', 'skin'], ['hat', 'hat'], ['clothes', 'clothes'], ['parachute', 'chute'], ['parachute', 'pattern']];
  const it = begin(id), pictures = () => KINDS.map(([kind, what]) => { const tree = it.tree(kind); return keys(tree, what).map(key => every(by(tree, `${what}:${key}`), (_, node) => node.tag === 'canvas').map(node => node.props.mark)); });
  const on = (kind, what) => every(it.tree(kind), props => props['aria-pressed'] === 'true' && String(props['data-focus']).startsWith(`${what}:`)).map(node => node.props['data-focus']);
  const wide = kind => every(by(it.tree(), `kind:${kind}`), props => 'data-all' in props)[0].props['data-all'].split('\n'), bare = pictures();
  assert.deepEqual([on('hat', 'hat'), on('clothes', 'clothes'), on('parachute', 'pattern')], [['hat:none'], ['clothes:none'], ['pattern:plain']]);
  applySettings(all[id], { outfit: { head: 'halo', body: 'spacesuit' }, parachute: { pattern: 'stars' } });
  try {
    const said = kinds(it.tree());
    assert.deepEqual([said.hat, said.clothes, said.parachute], [words, words, `${STRINGS['looks.sameSkin']}, ${words}`]);
    assert.deepEqual([on('hat', 'hat'), on('clothes', 'clothes'), on('parachute', 'pattern'), on('parachute', 'chute')], [[], [], [], ['chute:match']]);
    assert.deepEqual(pictures(), bare, 'every picture is as with nothing on');
    for (const kind of ['hat', 'clothes', 'parachute']) {
      assert.ok(wide(kind).includes(said[kind]), `${kind}: the list has room for it`);
      assert.ok(!/halo|spacesuit|stars/i.test(textOf(it.tree(kind))), `${kind}: nobody reads the name of a key`);
    }
    for (const [kind, key] of [['hat', 'hat:none'], ['clothes', 'clothes:cape'], ['parachute', 'pattern:plain']]) by(it.tree(kind), key).props.onclick();
    assert.deepEqual(it.did.map(([what, whose, partial]) => [what, whose, partial]), [['set', id, { outfit: { head: 'none' } }], ['set', id, { outfit: { body: 'cape' } }], ['set', id, { parachute: { pattern: 'plain' } }]]);
    const before = ['hat', 'clothes', 'parachute'].map(wide);
    applySettings(all[id], {});
    assert.deepEqual([on('hat', 'hat'), ['hat', 'clothes', 'parachute'].map(wide)], [['hat:none'], before], 'and the list stays as wide as it was');
    applySettings(all[id], { parachute: { color: MINE, pattern: 'stars' } });
    assert.equal(kinds(it.tree()).parachute, words, 'of a color and a pattern that aren’t there it is said once');
  } finally { applySettings(all[id], {}); }
});

test('everything that can be changed on this tab has its kind, by the name an Undo knows it by', () => {
  const of = change => kindOf(change)?.kind ?? null;
  assert.deepEqual(['clawd skin', 'clawd paint', 'clawd outfit head', 'clawd outfit body', 'clawd block', 'clawd size', 'clawd parachute color', `${MINE} name`, `${MINE} arms`, `${MINE} eyes`].map(of), ['skin', 'skin', 'hat', 'clothes', 'blocks', 'size', 'parachute', 'made', 'made', 'skin']);
  assert.deepEqual([kindOf('clawd outfit head').id, of('clawd does nap'), of('clawd activity'), of('screen companions'), of(null)], ['clawd', null, null, null, null]);
});

test('dots are for the plain colors only, and what is on is marked in both ways', () => {
  const dots = begin('bit').tree(), plain = every(dots, isClass('dot')).map(node => node.props['data-focus'].slice(5));
  assert.deepEqual(plain, Object.keys(SKINS).filter(key => key !== 'original' && !SKINS[key].fx));
  assert.equal(every(begin('bit', { dots: 'pictures' }).tree(), isClass('dot')).length, 0);
  applySettings(all.bit, { skin: 'gold' });
  try { for (const how of ['dots', 'pictures']) assert.deepEqual(every(begin('bit', { dots: how }).tree(), props => props['aria-pressed'] === 'true' && String(props['data-focus']).startsWith('skin:')).map(node => node.props['data-focus']), ['skin:gold']); } finally { applySettings(all.bit, {}); }
});

test('the special ones are large, whatever the plain colors are: a row of dots under a heading, or pictures after them', () => {
  const large = dots => every(begin('bit', { dots }).tree(), isClass('figures'))[0].children.map(one => one.props['data-focus'].slice(5)), rest = Object.keys(SKINS).filter(key => key !== 'original' && !SKINS[key].fx), dots = large('dots');
  assert.deepEqual([dots[0], dots.some(key => rest.includes(key)), Object.keys(SKINS).filter(key => SKINS[key].fx).every(key => dots.includes(key))], ['original', false, true]);
  assert.deepEqual(large('pictures'), [...dots, ...rest]);
  assert.deepEqual(['dots', 'pictures'].map(how => heads(begin('bit', { dots: how }).tree())), [[STRINGS.colors], []], 'and no heading is left without anything');
});

test('a dot has no room for its name: while it’s tried on that stands beside the heading, and what is worn never does', () => {
  const it = begin('bit');
  by(it.tree(), 'skin:blue').props.onpointerenter({ currentTarget: target });
  assert.deepEqual([heads(it.tree()), by(it.tree(), 'skin:blue').props['aria-label']], [[`${STRINGS.colors}Blue`], 'Blue']);
  by(it.tree(), 'skin:gold').props.onpointerenter({ currentTarget: target });
  assert.deepEqual(heads(it.tree()), [STRINGS.colors], 'a figure says its own');
});

test('None is a word and no picture; every other hat is a picture of it with that hat', () => {
  const tree = begin('clawd').tree('hat'), none = by(tree, 'hat:none'), crown = by(tree, 'hat:crown');
  assert.deepEqual([textOf(none), textOf(crown), every(none, (_, node) => node.tag === 'canvas').length, every(crown, (_, node) => node.tag === 'canvas').length], ['None', 'Crown', 0, 1]);
  assert.notEqual(every(crown, (_, node) => node.tag === 'canvas')[0].props.mark, every(by(tree, 'hat:tophat'), (_, node) => node.tag === 'canvas')[0].props.mark);
});

test('the pointer or the keyboard on one tries it on and saves nothing; leaving ends that; only a press saves', () => {
  const { tree, did, place, picture } = begin('clawd');
  for (const [kind, key, what] of [['skin', 'skin:gold', { skin: 'gold' }], ['hat', 'hat:crown', { outfit: { head: 'crown' } }], ['clothes', 'clothes:none', { outfit: { body: 'none' } }]]) for (const event of ['onpointerenter', 'onfocusin']) {
    by(tree(kind), key).props[event]({ currentTarget: target });
    assert.deepEqual([did.splice(0), place.trying], [[['try', { id: 'clawd', ...what }]], { id: 'clawd', ...what }], `${key} ${event}`);
    every(tree(), props => props.role === 'group' && props.onpointerleave)[0].props.onpointerleave();
    assert.deepEqual([did.splice(0), place.trying], [[['try', null]], null]);
  }
  by(tree('skin'), 'skin:gold').props.onclick();
  assert.deepEqual(did.splice(0).map(([what, id, partial]) => [what, id, partial]), [['set', 'clawd', { skin: 'gold' }]]);
  assert.equal(picture().scene, 'close');
});

test('a parachute is there only for one that uses it; a color that is tried on is seen in the air', () => {
  const has = id => 'parachute' in kinds(begin(id).tree()), id = FLYER, it = begin(id);
  assert.deepEqual([has(id), IDS.filter(has)], [true, []], 'none of ours has one');
  assert.equal(by(begin('bit').tree('parachute'), 'show:parachute'), null);
  assert.ok(by(it.tree('parachute'), 'show:parachute'));
  applySettings(all[id], { does: { parachute: false } });
  try { assert.deepEqual(keys(it.tree(), 'chute'), [], 'switched off, there is nothing to choose for it'); } finally { applySettings(all[id], {}); }
  assert.deepEqual([heads(it.tree()), keys(it.tree(), 'pattern').length > 1], [[STRINGS.colors, STRINGS.chutePattern], true]);
  by(it.tree(), 'chute:gold').props.onpointerenter({ currentTarget: target });
  assert.deepEqual([it.picture(), it.did.splice(0)], [{ scene: 'chute', cast: [id] }, [['try', { id, parachute: { color: 'gold' } }]]]);
  by(it.tree(), 'chute:match').props.onclick();
  assert.deepEqual(it.did.at(-1).slice(0, 3), ['set', id, { parachute: { color: 'match' } }]);
});

test('a parachute in the color Original, which only a host can choose, is named in the list and marked beside it; nobody else is offered it', () => {
  const id = FLYER, it = begin(id), on = () => every(it.tree('parachute'), props => props['aria-pressed'] === 'true' && String(props['data-focus']).startsWith('chute:')).map(one => one.props['data-focus']);
  assert.ok(!keys(it.tree('parachute'), 'chute').includes('original'));
  applySettings(all[id], { parachute: { color: 'original' } });
  try {
    assert.deepEqual([kinds(it.tree()).parachute, on()], ['Original', ['chute:original']]);
    const those = keys(it.tree(), 'chute');
    applySettings(all[id], { parachute: { color: 'gold' } });
    assert.deepEqual([keys(it.tree(), 'chute'), on()], [those, ['chute:gold']], 'while the page is open nothing moves when another one is chosen');
  } finally { applySettings(all[id], {}); }
  assert.ok(!keys(begin(id).tree('parachute'), 'chute').includes('original'));
});

// Whether two parachutes always look the same on it, as the engine draws them: at any moment, since a shine goes over some.
function sameCanopies(design) {
  const drawn = new Map(), ctx = { save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, translate() {}, rotate() {}, scale() {}, setTransform() {}, drawImage() {} };
  function draw(color, now) {
    const id = `${color} ${now}`, before = env.ctx, seen = [];
    if (drawn.has(id)) return drawn.get(id);
    const me = Object.assign(makeCompanion(design, 1), { x: 60, y: 60, chute: 1, parachute: { color, pattern: 'plain' } });
    env.ctx = { ...ctx, fillRect(...box) { seen.push(`${box} ${this.fillStyle}`); } };
    try { drawCompanion(me, now); } finally { env.ctx = before; }
    drawn.set(id, seen.join('\n'));
    return drawn.get(id);
  }
  return (a, b) => Array.from({ length: 17 }, (_, i) => i * 200).every(now => draw(a, now) === draw(b, now));
}
test('of its own skins and somebody’s own, a parachute has only those that look different from all before them, and always the one that is chosen', t => {
  t.mock.method(Math, 'random', () => 0.5);
  // (Each of ours as if it had no way of its own to travel: only then it has a parachute.)
  const left = [], them = Object.fromEntries(IDS.map(id => { const { travel, ...moves } = design(id).moves, me = makeCompanion({ ...design(id), moves }, 4); applySettings(me, {}); return [id, me]; }));
  const start = id => begin(id, { all: them }), flyers = IDS.filter(id => 'parachute' in kinds(start(id).tree()));
  assert.ok(flyers.length > 50, `${flyers.length} have one`);
  for (const id of flyers) {
    const { design } = them[id], those = keys(start(id).tree('parachute'), 'chute'), own = skinsFor(design).filter(key => !SKINS[key]), out = own.filter(key => !those.includes(key)), same = sameCanopies(design);
    assert.deepEqual(those.filter(key => SKINS[key]).toSorted(), skinsFor(design).filter(key => SKINS[key] && key !== 'original').toSorted(), `${id}: the skins that everybody has are all there`);
    for (const key of those.filter(key => own.includes(key))) for (const other of those.slice(0, those.indexOf(key))) assert.ok(!same(key, other), `${id}: ${key} looks like ${other}`);
    for (const key of out) assert.ok(those.some(other => same(key, other)), `${id}: ${key} looks like none of those that are there`);
    left.push(...out.map(key => [id, key]));
  }
  assert.ok(left.length > 10, `${left.length} are left out`);
  const [id, key] = left[0], usual = keys(start(id).tree('parachute'), 'chute');
  applySettings(them[id], { parachute: { color: key } });
  const it = start(id), those = keys(it.tree('parachute'), 'chute');
  assert.deepEqual([those.length, by(it.tree(), `chute:${key}`).props['aria-pressed']], [usual.length + 1, 'true']);
  applySettings(them[id], {});
  assert.deepEqual([keys(it.tree(), 'chute'), keys(start(id).tree('parachute'), 'chute')], [those, usual], 'it stays while the page is open');
});

test('two parachutes that differ only in how their colors are written down are the same one', () => {
  const [first, second] = [MINE, 'my-000000000002'], own = { [first]: { label: 'Sea', colors: { B: '#3d86e0' } }, [second]: { label: 'Lake', colors: { B: '#3D86E0' } } };
  const { design } = all[FLYER], its = makeCompanion({ ...design, skins: { ...design.skins, ...own } }, 4);
  applySettings(its, {});
  const those = keys(begin(FLYER, { all: { ...all, [FLYER]: its } }).tree('parachute'), 'chute');
  assert.deepEqual([first, second].map(key => those.includes(key)), [true, false]);
});

test('a chosen skin whose file isn’t there: the list says so, nothing is marked as if it was chosen, and another one can be', () => {
  const id = FLYER, words = STRINGS['looks.notHere'], on = tree => every(tree, props => props['aria-pressed'] === 'true' && /^(skin|chute):/.test(props['data-focus'])).map(one => one.props['data-focus']);
  applySettings(all[id], { skin: MINE, parachute: { color: MINE, pattern: 'stripes' } });
  try {
    const it = begin(id), said = kinds(it.tree('skin')), wide = kind => every(by(it.tree(), `kind:${kind}`), props => 'data-all' in props).map(one => one.props['data-all']);
    assert.deepEqual([said.skin, said.parachute.startsWith(`${words}, `), on(it.tree('skin')), on(it.tree('parachute'))], [words, true, [], []]);
    by(it.tree('skin'), 'skin:original').props.onclick();
    by(it.tree('parachute'), 'chute:match').props.onclick();
    assert.deepEqual(it.did.map(([what, whose, partial]) => [what, whose, partial]), [['set', id, { skin: 'original' }], ['set', id, { parachute: { color: 'match' } }]]);
    const before = [wide('skin'), wide('parachute')];
    applySettings(all[id], {});
    assert.deepEqual([on(it.tree('skin')), on(it.tree('parachute')), [wide('skin'), wide('parachute')]], [['skin:original'], ['chute:match'], before], 'and the list stays as wide as it was');
  } finally { applySettings(all[id], {}); }
});

// The edge of a dot against what it lies on, as eyes see it (WCAG): a white one in the light and a black one in the dark are nothing without.
test('every plain color can be told from the page behind it, in all five colors, in the light and in the dark', () => {
  const edges = [...LOOK_CSS.matchAll(/--dot-edge: rgba\(([^)]+)\)/g)].map(([, its]) => its.split(',').map(Number)), EDGE = { light: edges[0], dark: edges.at(-1) };
  assert.ok(EDGE.light[0] < 128 && EDGE.dark[0] > 128, 'a dark edge in the light, a light one in the dark');
  const hex = text => [1, 3, 5].map(at => parseInt(text.slice(at, at + 2), 16)), bright = rgb => rgb.map(v => v / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const apart = (a, b) => { const [low, high] = [bright(a), bright(b)].sort((x, y) => x - y); return (high + 0.05) / (low + 0.05); };
  for (const [name, its] of Object.entries(COLORS)) for (const [mode, look] of Object.entries(its)) {
    const sheet = hex(look.sheet), [r, g, b, much] = EDGE[mode];
    for (const key of Object.keys(SKINS).filter(key => SKINS[key].color && !SKINS[key].fx)) {
      const color = hex(SKINS[key].color), edge = color.map((v, i) => [r, g, b][i] * much + v * (1 - much));
      assert.ok(Math.max(apart(color, sheet), apart(edge, sheet)) >= 3, `${key} in ${name}, ${mode}`);
    }
  }
});

// ---------- how large ----------
test('beside it stand those on the screen, two on each side, and nobody who isn’t there', () => {
  const [a, b, c, d, e] = IDS.filter(id => !['voxel', 'bit', 'snowman'].includes(id)), row = (on, id = a) => besides(id, begin(id, { on }).does);
  assert.deepEqual([row([a, b, c, d, e]), row([a, b]), row([b, 'gone', c]), row([b, c, 'bit'])], [[b, c, a, d, e], [b, a], [b, c, a], [b, c, a, 'bit']]);
});
test('with one on the screen, or nobody, it’s always the same three: ours, no app’s and nobody’s mascot, and clearly of different sizes', () => {
  const others = IDS.filter(id => !['voxel', 'bit', 'snowman'].includes(id)), [a, b] = others, row = (on, id = a) => besides(id, begin(id, { on }).does);
  for (const on of [[], [a], [b], ['gone'], ['bit']]) assert.deepEqual(row(on), ['voxel', 'bit', a, 'snowman'], String(on));
  assert.deepEqual([row([], 'bit'), row(['voxel'], 'voxel')], [['voxel', 'snowman', 'bit'], ['bit', 'snowman', 'voxel']], 'one of them is compared with the other two');
  const three = ['voxel', 'bit', 'snowman'].map(design), high = three.map(its => its.body.art.length);
  assert.ok(three.every(its => !['Apps', 'Mascots'].includes(its.group)), three.map(its => its.group).join());
  assert.ok(high[1] - high[0] >= 3 && high[2] - high[1] >= 3, high.join());
});

const at = tree => every(tree, isClass('slider'))[0].props;
test('the others are seen while somebody is at the slider, and gone as soon as they go on to something else', () => {
  const it = begin('bit', { on: ['bit', 'clawd'] }), isShown = () => it.picture().scene === 'line';
  it.tree('size');
  assert.deepEqual([isShown(), it.picture()], [false, { scene: 'close', cast: ['bit'] }]);
  at(it.tree()).onpointerenter();
  mock.timers.tick(40);
  const crossing = isShown();
  at(it.tree()).onpointerleave();
  mock.timers.tick(400);
  assert.deepEqual([crossing, isShown()], [false, false], 'one that only crosses it shows nobody');
  at(it.tree()).onpointerenter();
  mock.timers.tick(400);
  assert.deepEqual(it.picture(), { scene: 'line', cast: ['clawd', 'bit'], front: 'bit' });
  by(it.tree(), 'kind:skin').props.onclick();
  assert.deepEqual([isShown(), isAtSize(it.place)], [false, false], 'at once, not only when a skin is tried on');
  by(it.tree(), 'kind:size').props.onclick();
  assert.equal(isShown(), false, 'and they don’t come back by themselves');
  // With the keyboard at once, and until it goes on.
  at(it.tree()).onfocusin({ target });
  assert.equal(isShown(), true);
  at(it.tree()).onfocusout();
  assert.equal(isShown(), false);
  at(it.tree()).onfocusin({ target });
  it.place.turn({ tab: 'moves' });
  assert.deepEqual([it.picture(), isAtSize(it.place)], [{ scene: 'wide', cast: ['bit'] }, false], 'on the other tab they’re gone, too');
});

test('a step of the slider is saved as a pull, and the mark puts it back to everyone’s size', () => {
  const { tree, did } = begin('clawd');
  by(tree('size'), 'size').props.oninput({ currentTarget: { value: '4' } });
  every(tree(), props => 'data-size' in props)[0].children.at(-2).children.find(node => node.tag === 'button').props.onclick();
  assert.deepEqual(did, [['set', 'clawd', { size: 2 }, 'Size', { pull: 'size' }], ['set', 'clawd', { size: 0 }, 'Size', undefined]]);
});

// ---------- what somebody made ----------
const skin = (id, name, more = {}) => ({ id, name, isOn: false, mark: null, wear() {}, ...more });
test('their own skins have a place of their own, with the way to a new one; when there can’t be more it’s locked and says why', () => {
  let worn = 0, made = 0;
  const own = { full: null, make: () => made++, skins: [skin(MINE, 'Sunset', { mark: 'Unfinished changes', wear: () => worn++ })], lines: [] };
  const it = begin('bit', { own }), tile = by(it.tree(), `own:${MINE}`), make = by(it.tree(), 'skins:make');
  assert.deepEqual([tile.props['aria-label'], every(tile, isClass('stillmark'))[0].props.title, make.props['aria-label'], make.props['aria-disabled'] ?? null], ['Sunset: Unfinished changes', 'Unfinished changes', 'Make your own skin', null]);
  tile.props.onpointerenter({ currentTarget: target });
  assert.deepEqual([it.did, worn], [[['try', { id: 'bit', skin: MINE }]], 0]);
  tile.props.onclick();
  make.props.onclick();
  assert.deepEqual([worn, made], [1, 1]);
  own.full = 'You have 100.';
  const tree = it.tree(), full = by(tree, 'skins:make').props;
  assert.deepEqual([full['aria-disabled'], full.title, full.onclick ?? null], ['true', 'You have 100.', null]);
  assert.ok(full['aria-describedby']);
  assert.deepEqual(every(tree, props => props.id === full['aria-describedby']).map(textOf), [own.full]);
  assert.equal(by(tree, `own:${MINE}`).props['aria-describedby'], undefined);
  assert.equal(by(begin('bit').tree(), 'skins:make'), null, 'a host in which none can be made has no such button');
});

test('a line stands under them with its buttons, and its place is there as long as they have a skin', () => {
  const pressed = [], line = { key: `bit:${MINE}`, name: 'Sunset', says: ['Unfinished changes'], isNew: false, picture: null, buttons: [{ focus: 'skin:change:x', text: 'Change', label: 'Change “Sunset”', sign: 'change', kind: '', does: byKey => pressed.push(byKey) }] };
  const own = { full: null, make() {}, skins: [skin(MINE, 'Sunset')], lines: [line] }, it = begin('bit', { own }), place = () => every(it.tree(), isClass('drafts'));
  assert.equal(textOf(place()[0]), 'SunsetUnfinished changesChange');
  for (const detail of [0, 1]) by(it.tree(), 'skin:change:x').props.onclick({ detail });
  assert.deepEqual(pressed, [true, false], 'it’s told whether the keyboard pressed it');
  own.lines = [];
  assert.equal(place().length, 1, 'nothing below moves when another one is put on');
  own.lines = [{ ...line, text: 'Sunset was deleted', says: [], buttons: [] }];
  assert.equal(textOf(place()[0]), 'Sunset was deleted');
  own.skins = []; own.lines = [];
  assert.equal(place().length, 0);
});

test('a host that shows such skins but makes none: they can be put on like all the others', () => {
  const its = makeCompanion({ ...design('bit'), skins: { ...design('bit').skins, [MINE]: { label: 'Sunset', colors: { B: '#e5484d' } } } }, 4);
  applySettings(its, {});
  const { tree, did } = begin('bit', { all: { ...all, bit: its } });
  by(tree(), `skin:${MINE}`).props.onclick();
  assert.deepEqual(did[0].slice(0, 4), ['set', 'bit', { skin: MINE }, 'Sunset']);
});

test('one that somebody made has its card as a kind of its own, called as it is, and its eyes beside its skins; one of ours has a copy to offer under the list instead', () => {
  const its = makeCompanion({ ...design('bit'), id: MINE, name: 'Luma' }, 4), card = () => Object.assign(document.createElement('section'), { className: 'card' });
  openPage();
  applySettings(its, {});
  const it = begin(MINE, { all: { ...all, [MINE]: its }, on: [], mine: { isMade: id => id === MINE, cardFacts: () => [], card, eyesFacts: () => [], eyes: () => null } }), last = Object.entries(kinds(it.tree())).at(-1);
  assert.deepEqual([last, by(it.tree(), 'kind:made').props['aria-label']], [['made', 'Luma'], `${STRINGS['looks.made']}: Luma`]);
  assert.equal(every(by(it.tree(), 'kind:made'), (_, node) => node.tag === 'small')[0].props['data-all'], 'Luma', 'there is room for its name, however short its title is');
  const parts = kind => every(every(it.tree(kind), isClass('kind'))[0], (_, node) => node.build).map(node => node.props.key);
  assert.deepEqual([parts('skin'), parts('made'), openOf(it.tree())], [['recolor', 'eyes'], ['made'], ['made']]);
  const copy = document.createElement('button'), bit = begin('bit', { copy });
  assert.deepEqual([kinds(bit.tree()).made, every(bit.tree(), isClass('at-side'))[0].children.map(one => one.props.key)], [undefined, ['list', 'copy']]);
  const under = every(begin('bit', { copy, isWide: false }).tree(), isClass('looks-in'))[0].children.map(one => one.props.key);
  assert.deepEqual([under[0], under.at(-1), under.length], ['list', 'copy', 3], 'where the list lies above, the copy comes last');
});

test('Change is there when it can be changed, and the lines about it stand under its head', () => {
  let changed = 0;
  assert.equal(by(begin('bit').tree(), 'made:change'), null, 'one of ours has no such button');
  const it = begin('bit', { edit: { focus: 'made:change', title: 'Change Pip', does: () => changed++ }, stopped: { text: 'It stopped.', buttons: [] }, about: { text: 'Unfinished changes', buttons: [] } }), tree = it.tree();
  by(tree, 'made:change').props.onclick();
  const [notes] = every(tree, isClass('notes'));
  assert.deepEqual([changed, notes.children.map(textOf)], [1, ['It stopped.', 'Unfinished changes']]);
  by(tree, 'hero:about').props.onclick();
  assert.deepEqual(every(it.tree(), isClass('notes'))[0].children.map(textOf), ['It stopped.', 'Unfinished changes', by(tree, 'hero:about').props.title], 'however long the description is, they stay in sight');
});

test('one that isn’t on the screen offers to go there, and the same place says that it’s there once that was pressed', () => {
  const it = begin('clawd', { on: [] });
  by(it.tree(), 'hero:onScreen').props.onclick();
  assert.deepEqual(it.did, [['put', 'clawd', true]]);
  it.at.on = ['clawd'];
  assert.deepEqual([by(it.tree(), 'hero:onScreen').tag, textOf(by(it.tree(), 'hero:onScreen'))], ['span', 'On screen']);
  assert.equal(by(begin('bit').tree(), 'hero:onScreen'), null, 'one that was there already says nothing');
});

test('its name says the whole description, and folds it out under the head', () => {
  const it = begin('bit'), name = by(it.tree(), 'hero:about'), says = name.props.title;
  assert.ok(says.length > 80);
  assert.equal(every(it.tree(), isClass('notes')).length, 0);
  const arrow = () => every(by(it.tree(), 'hero:about'), isClass('ic')).map(({ props }) => isClass('down')(props));
  assert.deepEqual(arrow(), [false], 'an arrow says that there is something to open');
  name.props.onclick();
  assert.equal(textOf(every(it.tree(), isClass('notes'))[0]), says);
  assert.deepEqual(arrow(), [true], 'and turns');
});

// ---------- drawn again ----------
test('with colors somebody chose, a picture is the same one at every drawing, however many skins there are', () => {
  const id = IDS.find(id => skinsFor(all[id].design).length > 8 && all[id].design.outfits?.includes('head')), marks = () => every(begin(id, { dots: 'pictures' }).tree(), (_, node) => node.tag === 'canvas').map(node => node.props.mark);
  applySettings(all[id], { skin: 'gold', paint: { [Object.keys(all[id].design.body.palette)[0]]: false } });
  try { assert.ok(marks().some(mark => /\|gold\+\d/.test(mark)), 'it’s a look of its own'); assert.deepEqual(marks(), marks()); } finally { applySettings(all[id], {}); }
});

test('it’s drawn in a page: a press changes what is on, and nothing else is another element', () => {
  const { body } = openPage(), root = document.createElement('div'), it = begin('bit');
  body.append(root);
  draw(root, it.tree('skin'));
  // (What changes color is made anew with every skin: it says something about that one.)
  const those = () => [...root.querySelectorAll('[data-focus]')].filter(node => node.getAttribute('data-focus') !== 'recolor'), before = those(), gold = root.querySelector('[data-focus="skin:gold"]');
  assert.ok(gold.querySelectorAll('canvas').length, 'with its picture in it');
  document.activeElement = gold;
  applySettings(all.bit, { skin: 'gold' });
  try { draw(root, it.tree()); } finally { applySettings(all.bit, {}); }
  const after = those();
  assert.deepEqual([gold.getAttribute('aria-pressed'), document.activeElement === gold, after.length === before.length && after.every((node, i) => node === before[i])], ['true', true, true]);
});

test('what changes color opens and closes, also when the page of the same companion was opened a second time', () => {
  const { body } = openPage(), root = document.createElement('div'), it = begin('chrome'), line = () => root.querySelector('[data-focus="recolor"]'), press = () => { line().click(); draw(root, it.tree()); return line().getAttribute('aria-expanded'); };
  body.append(root);
  draw(root, it.tree());
  it.place.go('one', { id: 'chrome' });
  draw(root, it.tree());
  assert.deepEqual([line().getAttribute('aria-expanded'), press(), press()], ['false', 'true', 'false']);
});
