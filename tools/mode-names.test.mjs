// The names of what a mode can switch by itself (engine/mode-names.js), over all companions, the player skins, and made ones with
// everything a made one can have, by chance and drawn: one name for each thing and one thing for each name, with and without the
// abilities. And the sizes that go with them (engine/mode-sizes.js): a new ability without a line there fails here.
//   node --test tools/mode-names.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { allAbilities, partsOf } from './lib/sizes.mjs';
import { plain } from './lib/hostile-designs.mjs';
import { randomFrom } from '../preview/gallery/random.js';

const abilities = await allAbilities();                                     // (only their files: the engine knows none of them yet)
const { registerAbilities, ultrasOf } = await import('../engine/abilities.js');
const { ACTIONS, ALWAYS, actionsFor, attackMoves, attackStyle, hasSwitch, possible, sleepStyle } = await import('../engine/catalog.js');
const { makeCompanion } = await import('../engine/companion.js');
const { MADE_DEFAULTS, MADE_MOVES } = await import('../engine/made-moves.js');
const { sizeOf } = await import('../engine/mode-rules.js');
const { KINDS, MODE_EVENTS, MODE_SIZES, RENAMED, aboutName, eventsOf, known, nameNow, nameOf, namesFor, sizeOfName } = await import('../engine/mode-names.js');
const { SIZES } = await import('../engine/mode-sizes.js');
const { layOwn } = await import('../engine/own-play.js');
const { isSwitched } = await import('../engine/play-moments.js');
const { isPlayName } = await import('../engine/plays-here.js');
const { withPlays } = await import('../engine/plays.js');
const { momentsOf } = await import('./lib/our-plays.mjs');
const { testDesign } = await import('./skin/test-design.mjs');
const { TEST_SKINS } = await import('./skin/test-skins.mjs');

// ---------- everybody ----------
const read = async path => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
const ours = Object.fromEntries(await Promise.all((await read('../companions/index.json')).map(async id => [id, await read(`../companions/${id}/design.json`)])));
const MORE = ['hop', 'travel', 'pointer', 'win', 'lose', 'fight'];
const drawnFor = (design, id = design.id) => withPlays({ ...layOwn(design, Object.values(momentsOf(design, { more: MORE })).map(file => ({ for: design.id, ...file }))).design, id });
const madeId = n => `my-${String(n).padStart(12, '0')}`, made = (n, moves, more) => ({ ...plain(more), id: madeId(n), moves });
const withPart = as => Object.keys(MADE_MOVES).filter(name => MADE_MOVES[name].as.includes(as));
// By chance: a few of all there is, of each kind, whoever has it else.
function byChance(seed) {
  const random = randomFrom(seed * 2654435761 >>> 0), one = list => list[Math.floor(random() * list.length)];
  const all = part => [...abilities].filter(([, ability]) => ability[part]).map(([name]) => name), some = part => [...new Set(Array.from({ length: Math.floor(random() * 5) }, () => one(all(part))))];
  const idle = some('idle');
  return { ...made(1000 + seed, { idle, travel: some('travel').filter(name => !idle.includes(name)), weather: some('snow'), attack: one(['sword', ...all('attack')]), sleep: one(['bed', 'sit', ...all('sleep')]),
    ...(random() < 0.5 && { pointer: one(all('pointer')) }), ...(random() < 0.3 && { no: ['hook', 'lean'] }) }), fight: { ultra: some('ultra') } };
}
const everybody = [
  ...Object.values(ours), ...Object.keys(TEST_SKINS).map(testDesign),
  ...Object.keys(MADE_DEFAULTS).map((kind, i) => made(i + 1, MADE_DEFAULTS[kind])), made(4, { idle: withPart('idle'), travel: withPart('travel').filter(name => !MADE_MOVES[name].as.includes('idle')), pointer: 'nekochase' }),
  ...['bit', 'clawd', 'docker', 'ares', 'capybara'].map(id => drawnFor(ours[id])), drawnFor({ ...made(5, MADE_DEFAULTS.legs), id: 'bit' }, madeId(5)),
  ...Array.from({ length: 300 }, (_, seed) => byChance(seed + 1)),
];

// What a companion has that is switched by itself, as the engine knows it: [which thing it is, ...all the ways to ask for it].
const both = (kind, id) => [{ kind, id }, { id }];
function thingsOf(design) {
  const { idle = [], travel = [], weather = [] } = design.moves ?? {}, ready = list => list.filter(name => !isPlayName(name));
  return [
    ...actionsFor(design).filter(({ id, own }) => !own && (hasSwitch(id) || id === 'nap')).map(({ id }) => [`action ${id}`, ...both('does', id)]),
    ...ALWAYS.filter(({ id }) => possible(design, id)).map(({ id }) => ['the game', ...both('does', id)]),
    ...ready(travel).map(id => [`way ${id}`, ...both('travel', id)]),
    ...ready(idle).map(id => [`its ${id}`, ...both('idle', id)]),
    ...weather.map(id => [`its ${id}`, { kind: 'snow', id }]),
    ...attackMoves(design).map(({ id }) => [id, ...both('attack', id)]),
    ...ultrasOf(design).map(id => [`last resort ${id}`, { kind: 'epic', id }, { id }]),
    ...(design.plays ?? []).filter(({ as }) => isSwitched(as)).map(({ id, as }) => [`drawn ${id}`, { kind: 'play', id }, { id: `${design.id}.${id}` }, { kind: as, id: `${design.id}.${id}` }]),
  ];
}
const PARTS_OF_ONE = ['walk', 'hop', 'sleep', 'pointer', 'attack', 'always'];

// ---------- before any ability is loaded ----------
const asked = design => [...thingsOf(design).flatMap(([, ...ways]) => ways), ...PARTS_OF_ONE.map(kind => ({ kind, id: String(design.moves?.[kind]) }))];
// (The single attacks are known only later, but in a companion's settings they can stand already.)
const attackIds = design => (abilities.get(attackStyle(design))?.moves ?? []).map(move => `attack.${attackStyle(design)}.${move.id}`).filter((_, i, all) => all.length > 1);
const before = new Map(everybody.map(design => [design, asked(design).map(ask => [ask, nameOf(design, ask)])])), attacksBefore = new Map(everybody.map(design => [design, attackIds(design).map(id => nameOf(design, { id }))]));
const early = {
  names: [namesFor(ours.ares), namesFor(ours.capybara), namesFor(ours.kitsune)], attack: [aboutName(ours.ares, 'attack:hoplite.thrust'), eventsOf(ours.ares, 'attack:hoplite.thrust'), known('attack:hoplite.thrust')],
  other: [aboutName(ours.ares, 'attack:gorgon.gaze'), sizeOfName(ours.capybara, 'idle:onsen'), known('idle:onsen'), known('attack:sword.cut')], bed: [aboutName(ours.kitsune, 'does:bed'), aboutName(ours.clawd, 'does:bed').name, aboutName(ours.ares, 'does:jetpack')],
};
const gone = design => `attack.${attackStyle(design)}.missing`, goneBefore = new Map(everybody.map(design => [design, nameOf(design, { id: gone(design) })]));
const styles = [...abilities].filter(([, { moves }]) => moves?.length).map(([style, { moves }]) => [style, moves]), stylesBefore = styles.map(([style, [{ id }]]) => known(`attack:${style}.${id}`)), nobodyBefore = known('attack:unknownstyle.blip');
registerAbilities(Object.fromEntries(abilities));

test('before its abilities are loaded a thing has the name it has after', () => {
  for (const design of everybody) {
    for (const [ask, name] of before.get(design)) assert.equal(nameOf(design, ask), name, `${design.id}: ${JSON.stringify(ask)}`);
    assert.deepEqual(attackIds(design), attackMoves(design).map(({ id }) => id), design.id);
    assert.deepEqual(attacksBefore.get(design), attackMoves(design).map(({ id }) => nameOf(design, { id })), design.id);
    assert.ok(attacksBefore.get(design).every(Boolean), design.id);
  }
});

test('what can\'t be told before they are loaded is null, and what this one can\'t do undefined', () => {
  assert.deepEqual(early, { names: [null, null, null], attack: [null, null, null], other: [undefined, 'playful', true, false], bed: [null, 'does:bed', undefined] });
  assert.deepEqual([aboutName(ours.ares, 'attack:hoplite.thrust').name, aboutName(ours.kitsune, 'does:bed')], ['attack:hoplite.thrust', undefined]);      // (its own way to sleep has none)
});

// Whoever saves the name of such a one asks known() again later.
test('an attack that isn\'t there any more has the name it would have until its ability is loaded, and none after', () => {
  let several = 0;
  for (const design of everybody) {
    if (attackMoves(design).length) { assert.equal(goneBefore.get(design), `attack:${attackStyle(design)}.missing`, design.id); several++; }
    assert.equal(nameOf(design, { id: gone(design) }), null, design.id);
    assert.equal(nameOf(design, { kind: 'attack', id: gone(design) }), null, design.id);
  }
  assert.ok(several > 40, `only ${several}`);
  assert.equal(known('attack:hoplite.missing'), false);
});

test('whether there is an attack isn\'t known while its ability is still to come, and what nobody has is never still to come', () => {
  assert.deepEqual([nobodyBefore, known('attack:unknownstyle.blip')], [false, false]);
  const wrong = styles.filter(([, moves], i) => stylesBefore[i] !== (moves.length > 1 ? null : false)).map(([style]) => style);
  assert.deepEqual(wrong, [], 'an ability with several attacks goes on the list SEVERAL in engine/mode-names.js, and no other does');
  for (const [style, moves] of styles) for (const { id } of moves) assert.equal(known(`attack:${style}.${id}`), moves.length > 1, `${style}.${id}`);
});

// ---------- one name, one thing ----------
test('no two things of a companion share a name, none has two, and none that can be switched is without one', () => {
  let things = 0;
  for (const design of everybody) {
    const names = new Map(), owners = new Map();
    for (const [thing, ...ways] of thingsOf(design)) {
      for (const ask of ways) {
        const name = nameOf(design, ask), say = `${design.id}: ${thing}, asked ${JSON.stringify(ask)}`;
        assert.ok(name && KINDS.includes(name.split(':')[0]), say);
        assert.equal(names.get(thing) ?? name, name, `${say} has two`);
        assert.equal(owners.get(name) ?? thing, thing, `${say} shares ${name}`);
        names.set(thing, name); owners.set(name, thing);
      }
    }
    things += names.size;
    assert.deepEqual(namesFor(design).map(({ name }) => name).sort(), [...owners.keys()].sort(), `${design.id}: all of them, each once`);
    for (const { name } of namesFor(design)) assert.equal(known(name), true, name);
  }
  assert.ok(things > 5000, `only ${things}`);
});

// Under Everyone a name stands for all who have it.
test('a name is the same ability for everybody', () => {
  const means = new Map();
  for (const design of everybody) for (const [thing, ask] of thingsOf(design)) {
    if (thing.startsWith('drawn')) continue;
    const name = nameOf(design, ask);
    assert.equal(means.get(name) ?? thing, thing, name);
    means.set(name, thing);
  }
});

test('whatever has a switch in the settings today has a name', () => {
  for (const design of everybody) for (const { id } of [...actionsFor(design), ...attackMoves(design)]) if (hasSwitch(id)) assert.ok(nameOf(design, { id }), `${design.id}: ${id}`);
});

test('the names are these', () => {
  const { ares, capybara, dog, gopher, clawd, tux } = ours, bear = everybody.find(({ id, plays }) => id === 'bit' && plays), play = as => bear.plays.find(one => one.as === as).id;
  const is = [
    [ares, { kind: 'travel', id: 'jetpack' }, 'does:jetpack'], [ares, { id: 'fight.duel' }, 'does:fight.duel'], [ares, { id: 'nap' }, 'does:nap'], [clawd, { kind: 'sleep', id: 'bed' }, 'does:bed'],
    [ares, { id: 'basketball.throw' }, 'does:basketball'], [ares, { id: 'basketball.catch' }, 'does:basketball'],
    [ares, { id: 'attack.hoplite.warcry' }, 'attack:hoplite.warcry'], [ares, { kind: 'epic', id: 'wrath' }, 'epic:wrath'], [clawd, { kind: 'epic', id: 'ultrathink' }, 'epic:ultrathink'], [gopher, { id: 'burrow' }, 'travel:burrow'],
    [capybara, { kind: 'idle', id: 'onsen' }, 'idle:onsen'], [capybara, { kind: 'snow', id: 'onsen' }, 'idle:onsen'], [tux, { kind: 'snow', id: 'snowslide' }, 'snow:snowslide'],
    [dog, { id: 'fetchball' }, 'idle:fetchball'], [bear, { id: `bit.${play('idle')}` }, `play:${play('idle')}`], [bear, { kind: 'play', id: play('fight') }, `play:${play('fight')}`],
    [bear, { id: 'bit.my-zzzzzzzzzzzz' }, 'play:my-zzzzzzzzzzzz'], [bear, { id: 'bit.scene-my-zzzzzzzzzzzz' }, 'play:scene-my-zzzzzzzzzzzz'],
  ];
  for (const [design, ask, name] of is) assert.equal(nameOf(design, ask), name, `${design.id}: ${JSON.stringify(ask)}`);
});

test('what there is exactly one of has no name of its own, nor what has no switch', () => {
  for (const design of everybody) {
    for (const kind of ['walk', 'hop', 'sleep', 'pointer', 'always', 'attack']) {
      const id = design.moves?.[kind];
      if (typeof id === 'string' && id !== 'bed') assert.equal(nameOf(design, { kind, id }), null, `${design.id}: ${kind} ${id}`);
    }
    for (const { id, as } of design.plays ?? []) if (!isSwitched(as)) assert.equal(nameOf(design, { id: `${design.id}.${id}` }), null, `${design.id}: a drawn ${as}`);
    for (const { id } of ACTIONS) if (!hasSwitch(id) && id !== 'nap') assert.equal(nameOf(design, { id }), null, id);
    for (const id of ['far', 'near', 'host:0:1', 'basketball', 'beds', 'ultra', 'constructor', '', 'attack.', `attack.${attackStyle(design)}.`, 'attack.nobody.blow', ...Object.values(design.fight?.with ?? {})]) {
      for (const ask of [{ id }, ...KINDS.map(kind => ({ kind, id }))]) assert.equal(nameOf(design, ask), null, `${design.id}: ${JSON.stringify(ask)}`);
    }
  }
});

test('a name nobody has is unknown, and says nothing and breaks nothing', () => {
  const odd = ['', ':', 'onsen', 'idle:', 'idle:nobody', 'idle:constructor', 'snow:onsen', 'does:nobody', 'does:dance.bounce', 'does:basketball.throw', 'attack:hoplite', 'attack:hoplite.nobody', 'attack:hoplite.thrust.more', 'attack:sword.cut',
    'attack:burrow.burrow', 'play:bit', 'play:my-short', 'sleep:roost', 'walk:profile', 'constructor:idle', '__proto__:x', 'epic:toString', 'Idle:onsen', 'attack:nobody.blow', 'attack:constructor.name', null, undefined, 7, {}, []];
  for (const name of odd) {
    assert.equal(known(name), false, String(name));
    for (const design of everybody.slice(0, 200)) for (const ask of [aboutName, sizeOfName, eventsOf]) assert.equal(ask(design, name), undefined, `${design.id}: ${String(name)}`);
  }
});

test('the only attack of one that has a single one is nothing that can be switched', () => {
  const single = Object.values(ours).map(design => [design, attackStyle(design), abilities.get(attackStyle(design))?.moves]).filter(([, , moves]) => moves?.length === 1);
  assert.ok(single.length);
  for (const [design, style, [{ id }]] of single) {
    const name = `attack:${style}.${id}`;
    assert.deepEqual([attackMoves(design), known(name), aboutName(design, name), namesFor(design).some(one => one.name.startsWith('attack:'))], [[], false, undefined, false], design.id);
    for (const ask of both('attack', `attack.${style}.${id}`)) assert.equal(nameOf(design, ask), null, `${design.id}: ${JSON.stringify(ask)}`);
  }
});

// With these old names and no others; what this version has of its own comes back afterwards.
function renamed(aliases, then) {
  const its = [...RENAMED], only = all => { RENAMED.clear(); for (const [old, now] of all) RENAMED.set(old, now); };
  only(aliases);
  try { return then(); } finally { only(its); }
}
test('what was renamed is found under both names', () => renamed([['idle:tub', 'idle:onsen'], ['does:rocket', 'does:jetpack'], ['attack:spearman.thrust', 'attack:hoplite.thrust'], ['attack:hoplite.poke', 'attack:hoplite.thrust'], ['idle:burrow', 'idle:onsen']], () => {
  assert.deepEqual([nameNow('idle:tub'), nameNow('idle:onsen'), known('idle:tub'), aboutName(ours.capybara, 'idle:tub').name, sizeOfName(ours.capybara, 'idle:tub')], ['idle:onsen', 'idle:onsen', true, 'idle:onsen', 'playful']);
  assert.deepEqual([nameOf(ours.capybara, { id: 'tub' }), nameOf(ours.capybara, { kind: 'idle', id: 'tub' }), nameOf(ours.ares, { id: 'rocket' })], ['idle:onsen', 'idle:onsen', 'does:jetpack']);
  assert.deepEqual(['attack.spearman.thrust', 'attack.hoplite.poke', 'attack.hoplite.thrust'].map(id => nameOf(ours.ares, { id })), Array(3).fill('attack:hoplite.thrust'), 'the ability or the attack was called something else');
  assert.equal(nameOf(ours.gopher, { id: 'burrow' }), 'travel:burrow', 'what it has today goes first');
}));

// An old name is one that nothing has without the list, and stands for one that something has. What is wrong with these:
const wrongIn = aliases => renamed([], () => aliases.flatMap(([old, now]) => [...(known(old) !== false ? [`${old} is in use`] : []), ...(known(now) !== true ? [`${old}: there is no ${now}`] : [])]));
test('a name something had once belongs to nothing else now', () => assert.deepEqual(wrongIn([...RENAMED]), []));
test('... which is checked against every name there is', () => {
  const live = renamed([], () => new Set(everybody.flatMap(design => namesFor(design).map(({ name }) => name))));
  for (const kind of KINDS) assert.ok([...live].some(name => name.startsWith(`${kind}:`)), kind);
  for (const name of live) assert.deepEqual(wrongIn([[name, name === 'does:think' ? 'does:nap' : 'does:think']]), [`${name} is in use`]);
  assert.deepEqual(wrongIn([['does:party.join', 'does:party.host']]), ['does:party.join is in use']);
  assert.deepEqual(wrongIn([['idle:tub', 'idle:nobody'], ['idle:bath', 'idle:tub'], ['idle:pool', 'idle:onsen']]), ['idle:tub: there is no idle:nobody', 'idle:bath: there is no idle:tub']);
});

// ---------- sizes ----------
const LINES = { idle: 'idle', travel: 'travel', pointer: 'pointer', weather: 'snow' };                 // the parts as tools/lib/sizes.mjs calls them -> here
test('every ability that has to have a size has a line in engine/mode-sizes.js, and every line an ability', () => {
  const wanted = { idle: new Set(), travel: new Set(), pointer: new Set(), snow: new Set(), epic: new Set() };
  for (const [name, ability] of abilities) {
    for (const { kind } of partsOf(ability)) if (kind !== 'weather' || !ability.idle) wanted[LINES[kind]].add(name);
    if (ability.ultra) wanted.epic.add(name);
  }
  for (const [kind, names] of Object.entries(wanted)) {
    assert.deepEqual([...names].filter(name => !Object.hasOwn(SIZES[kind], name)), [], `${kind}: no line yet. How to choose a size: the head of engine/mode-sizes.js`);
    assert.deepEqual(Object.keys(SIZES[kind]).filter(name => !names.has(name)), [], `${kind}: nothing is called that any more`);
  }
  const actions = ACTIONS.map(({ id }) => id).filter(id => nameOf({ body: {} }, { id })), alone = actions.filter(id => !eventsOf({ ...plain(), babies: {}, moves: { walk: 'none' } }, `does:${id}`)?.length && !['bed', 'nap'].includes(id));
  assert.deepEqual(alone.filter(id => !Object.hasOwn(SIZES.does, id)), [], 'an action of the catalog without a line');
  assert.deepEqual(Object.keys(SIZES.does).filter(id => !known(`does:${id}`)), []);
});

test('a size is a word, or two different ones: alone and with a friend', () => {
  for (const [kind, lines] of Object.entries(SIZES)) for (const [name, size] of Object.entries(lines)) {
    const words = [size].flat(), say = `${kind}: ${name}`;
    assert.ok(words.some(Boolean) && words.every(word => word === null || MODE_SIZES.includes(word)), say);
    if (Array.isArray(size)) assert.ok(size.length === 2 && size[0] !== size[1] && size[1] !== null && !['travel', 'pointer', 'snow', 'epic'].includes(kind), say);
    assert.equal(kind === 'epic', words.includes('epic'), say);
  }
});

const ALL_OF_AN_EVENT = ['party.host', 'party.join', 'fight.duel', 'fight.evil', 'pests', 'weather'].map(id => `does:${id}`);
test('everything has a size, but attacks, dances and the rows that stand for all an event brings', () => {
  for (const design of everybody) for (const { name, size, events, bySize } of namesFor(design)) {
    const as = design.plays?.find(({ id }) => `play:${id}` === name)?.as, none = name.startsWith('attack:') || ['dance', 'fight'].includes(as) || ALL_OF_AN_EVENT.includes(name), say = `${design.id}: ${name}`;
    if (none) assert.equal(size, null, say); else assert.ok(MODE_SIZES.includes(size), say);
    assert.equal(sizeOfName(design, name), size, say);
    assert.ok(size === null ? sizeOfName(design, name, true) === null : MODE_SIZES.includes(sizeOfName(design, name, true)), say);
    assert.deepEqual(eventsOf(design, name), events, say);
    assert.ok(bySize ? size : events.length, `${say} has something over it`);
    assert.equal(bySize && events.length > 0, name.startsWith('epic:') || !!(design.moves.idle?.includes(name.slice(5)) && design.moves.weather?.includes(name.slice(5))), say);
  }
});

test('the sizes are these', () => {
  const { clock, dog, cursor, elf, ares, capybara } = ours, both = (design, name) => [sizeOfName(design, name), sizeOfName(design, name, true)];
  assert.deepEqual([both(clock, 'idle:alarm'), both(elf, 'idle:helpsanta'), both(ares, 'idle:polish'), both(ares, 'epic:wrath'), both(ares, 'does:basketball')], [['playful', 'big'], ['calm', 'calm'], ['calm', 'calm'], ['epic', 'epic'], ['playful', 'playful']]);
  assert.deepEqual([both(ares, 'does:pointer'), both(cursor, 'does:pointer'), both(dog, 'does:pointer')], [['playful', 'playful'], ['big', 'big'], ['playful', 'playful']], 'its own way to play with the pointer counts');
  assert.deepEqual(aboutName(capybara, 'idle:onsen'), { name: 'idle:onsen', size: 'playful', events: ['snow'], bySize: true });
  assert.deepEqual(aboutName({ ...capybara, moves: { weather: ['onsen'] } }, 'idle:onsen').bySize, false, 'only a snow game');
  assert.deepEqual(aboutName({ ...capybara, moves: { idle: ['onsen'] } }, 'idle:onsen').events, [], 'only an own thing');
});

// What is small for the rules that let something begin is calm. (Those measure it as it is drawn on the companion.)
test('a drawn one that stays close is calm, any other playful', () => {
  const seen = { calm: 0, playful: 0 };
  for (const design of everybody.filter(({ plays }) => plays)) for (const change of [play => play, play => ({ ...play, times: 60 })]) {
    const its = { ...design, plays: design.plays.map(change) }, me = makeCompanion(its);
    for (const { id, as } of its.plays) {
      if (!['idle', 'travel'].includes(as)) continue;
      const size = sizeOfName(its, `play:${id}`);
      assert.equal(size, { small: 'calm', medium: 'playful' }[sizeOf(me, { id: `${its.id}.${id}` })], `${its.id}: ${as}`);
      seen[size]++;
    }
  }
  assert.ok(seen.calm > 3 && seen.playful > 3, JSON.stringify(seen));
});

// ---------- events ----------
test('every attack is for a fight or a bug, and each event is served by something', () => {
  const served = new Set(), one = { fights: [], bugs: [] };
  for (const design of everybody) for (const { name, events } of namesFor(design)) {
    assert.ok(events.every(event => MODE_EVENTS.includes(event)) && new Set(events).size === events.length, name);
    for (const event of events) served.add(event);
    if (!name.startsWith('attack:')) continue;
    assert.ok(events.length, name);
    if (events.length === 1 && !one[events[0]].includes(name)) one[events[0]].push(name);
  }
  assert.deepEqual([...served].sort(), ['bugs', 'evil', 'fights', 'naps', 'parties', 'pointer', 'snow']);
  assert.deepEqual([one.fights.sort(), one.bugs], [['blocks', 'bow', 'mace', 'rod'].map(id => `attack:playerfight.${id}`), ['attack:banditfight.munch']], 'the ones that are for one of the two alone');
});

test('the rows of a companion about events go with theirs, and nothing else of the catalog does', () => {
  const rows = { 'party.host': 'parties', 'party.join': 'parties', 'fight.duel': 'fights', 'fight.evil': 'evil', pests: 'bugs', pointer: 'pointer', weather: 'snow', nap: 'naps', bed: 'naps' };
  for (const design of everybody) for (const { name, events } of namesFor(design)) if (name.startsWith('does:')) assert.deepEqual(events, [rows[name.slice(5)]].filter(Boolean), name);
  assert.deepEqual(eventsOf(ours.ares, 'epic:wrath'), ['fights']);
  const drawn = everybody.find(({ plays }) => plays), of = as => eventsOf(drawn, `play:${drawn.plays.find(one => one.as === as).id}`);
  assert.deepEqual([of('dance'), of('fight'), of('idle'), of('travel')], [['parties'], ['fights'], [], []]);
});
