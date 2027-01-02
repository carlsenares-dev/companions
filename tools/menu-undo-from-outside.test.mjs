// The menu as its pages see it, with the runtime and a host that saves in a Map.
import './lib/pretend-page.mjs';
import { randomFrom } from '../preview/gallery/random.js';
import { designs, ids, live } from './lib/live.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';

const { t } = await import('../ui/strings.js');
const { createAround } = await import('../ui/around.js'), { readLook } = await import('../ui/theme.js');
const { createChanges } = await import('../ui/menu/changes.js'), { createHistory } = await import('../ui/menu/history.js');
const { createPlace } = await import('../ui/menu/place.js'), { createKnown } = await import('../ui/menu/known.js');
const { everyone } = await import('../ui/menu/pages/everyone.js'), { clicks } = await import('../ui/menu/pages/clicks.js');
const { looks } = await import('../ui/menu/pages/looks.js'), { moves } = await import('../ui/menu/pages/moves.js'), { add } = await import('../ui/menu/pages/add.js');

const MINE = 'my-000000000001', pair = ['bit', 'clawd'];
const event = { stopPropagation() {}, currentTarget: { closest: () => null, parentElement: { lastElementChild: null } } };

function controls(tree, found = {}) {
  if (Array.isArray(tree)) for (const child of tree) controls(child, found);
  else if (tree) {
    const focus = tree.props?.['data-focus'];
    if (focus) found[focus] = tree.props;
    if (tree.children) controls(tree.children, found);
  }
  return found;
}

function clickSettings(store) {
  const saved = () => JSON.parse(store.get('clicks') ?? '{"rule":true,"own":{}}');
  const restore = value => { store.set('clicks', JSON.stringify(value)); };
  return {
    saved, restore, of: id => saved().own[id] ?? saved().rule, all: rule => restore({ rule, own: {} }),
    set(id, on) {
      const { rule, own } = saved();
      if (rule === on) delete own[id]; else own[id] = on;
      restore({ rule, own });
    },
  };
}

async function open(store, cast, host = {}) {
  // live usually supplies explicit options. Here saved choices must win.
  const world = await live(cast, { storage: store, options: { size: Number(store.get('size') ?? 4), companions: undefined },
    weather: () => import('../engine/weather/index.js') });
  const { runtime } = world, place = createPlace(), known = createKnown(runtime), history = createHistory({ changed: known.keep });
  // The host saves everyone's size (as in web/embed.js).
  runtime.on('change', ({ type }) => {
    if (type === 'options') {
      const size = String(runtime.getOptions().size);
      if (store.get('size') !== size) store.set('size', size);
    }
  });
  const redraw = () => {}, around = createAround({ runtime, redraw, focus: {}, putOnScreen: host.putOnScreen });
  const opens = clickSettings(store), shown = [], said = [];
  const does = {
    runtime, place, known, around, host: { opens, settings: {}, rows: () => [] }, has: { snow: true },
    ...createChanges({ runtime, around, history, say: text => said.push(text), redraw }),
    get look() { return readLook(runtime); }, onScreen: () => runtime.getOptions().companions,
    isHidden: () => false, isNarrow: () => false, isWide: () => true, room: () => 700, notices: () => [], isPlaying: () => false, cannotShow: () => false,
    play: async (id, move) => { shown.push([id, move]); return { played: true }; }, snow: on => shown.push(on),
    fold: key => place.fold(key), turn: more => place.turn(more), shows() {}, reveal() {}, along() {}, redraw,
  };
  function page(draw) {
    if (draw === looks || draw === moves) {
      if (place.page !== 'one' || place.tab !== draw.name) place.go('one', { id: 'bit', tab: draw.name });
    } else if (place.page !== draw.name) place.go(draw.name);
    return controls(draw(place, does));
  }
  // (A hat is there while the hats are open.)
  function press(draw, focus) {
    if (draw === looks) openKind(focus.split(':')[0]);
    const button = page(draw)[focus];
    assert.ok(button?.onclick, focus);
    return button.onclick(event);
  }
  function openKind(kind) { page(looks)[`kind:${kind}`].onclick(event); }
  function observe() {
    history.observe();
    known.note(does.onScreen(), null);
  }
  observe();
  return { runtime, does, page, openKind, press, opens, shown, said, observe, close: world.close,
    release: () => history.settle(), undo: () => does.undo(), redo: () => does.redo() };
}

// Only one runtime can live at a time. Open a second menu on each step's storage after the first closes.
async function visit(read, run, { cast = pair, store = initial(), ...host } = {}) {
  const menu = await open(store, cast, host), again = [], shown = [], expected = [], stored = [];
  try {
    async function step(action, choice, saved = choice) {
      await action();
      await setImmediate();
      menu.observe();
      shown.push(read(menu));
      expected.push(choice);
      stored.push(saved);
      again.push(new Map(store));
    }
    await run(menu, step);
  } finally { await menu.close(); }
  const reopened = [];
  for (const saved of again) {
    const next = await open(saved, cast);
    try { reopened.push(read(next)); } finally { await next.close(); }
  }
  assert.deepEqual({ shown, reopened }, { shown: expected, reopened: stored });
}

const onScreen = ({ page }) => Object.entries(page(add)).filter(([name, p]) => name.startsWith('put:') && p['aria-checked'] === 'true').map(([name]) => name.slice(4)).sort();
const whoOpens = ({ page }) => Object.entries(page(clicks)).filter(([name, p]) => name.startsWith('clicks:') && p['aria-checked'] === 'true').map(([name]) => name.slice(7)).sort();
const bit = ({ runtime }) => runtime.getCompanion('bit');
const size = ({ page }) => Number(page(everyone).size['aria-valuetext']);
const chosen = ({ page, openKind }) => ['skin', 'hat'].flatMap(kind => { openKind(kind); return Object.entries(page(looks)).filter(([name, p]) => name.startsWith(`${kind}:`) && p['aria-pressed'] === 'true').map(([name]) => name); });
const initial = () => new Map([['onScreen', '["bit"]'], ['size', '4'], ['panel.moves', 'groups']]);

test('one Undo brings back all thirty click switches except the one already off', async () => {
  const cast = ids.slice(0, 31), before = cast.slice(1).sort();
  await visit(whoOpens, async ({ press, undo, redo }, step) => {
    await step(() => press(clicks, 'clicks:' + cast[0]), before);
    await step(() => press(clicks, 'allOff'), []);
    await step(undo, before);
    await step(redo, []);
    await step(undo, before);
    await step(undo, [...cast].sort());
  }, { cast });
});

test('a new exception elsewhere makes Undo skip All off and go straight to Size', async () => {
  await visit(menu => [size(menu), whoOpens(menu)], async ({ does, opens, press, undo, redo, said }, step) => {
    await step(() => does.setAll({ size: 6 }, 'Size'), [6, pair]);
    await step(() => press(clicks, 'allOff'), [6, []]);
    await step(() => opens.set('bit', true), [6, ['bit']]);
    await step(undo, [4, ['bit']]);
    await step(redo, [6, ['bit']]);
    assert.deepEqual(said, [t('frame.undone', { what: 'Size' }), t('frame.redone', { what: 'Size' })]);
  });
});

test('each pull of the size slider takes one Undo even across a change of direction', async () => {
  await visit(size, async ({ page, release, undo, redo }, step) => {
    const pull = (...values) => () => {
      for (const value of values) page(everyone).size.oninput({ currentTarget: { value: String(value - 2) } });
      release();
    };
    await step(pull(5, 6, 8, 7), 7);
    await step(pull(6, 5, 3), 3);
    await step(undo, 7);
    await step(undo, 4);
    await step(redo, 7);
    await step(redo, 3);
  });
});

function switches(menu) {
  const list = menu.page(moves), chosen = bit(menu).does;
  for (const name of Object.keys(list)) if (name.startsWith('moves:')) {
    if (!menu.does.place.isOpen(name)) menu.press(moves, name);
    Object.assign(list, menu.page(moves));
  }
  for (const move of ['drip', 'scatter']) assert.equal(list['does:' + move]?.['aria-checked'], String(chosen[move] ?? true), Object.keys(list).join(' '));
  return chosen;
}

test('one Undo restores a group of moves and keeps a different switch set elsewhere', async () => {
  const group = { drip: false, scatter: false }, other = { pointer: true };
  await visit(switches, async ({ does, runtime, undo, redo }, step) => {
    await step(() => does.set('bit', { does: group }, 'Travel'), group);
    await step(() => runtime.setCompanion('bit', { does: { ...group, ...other } }), { ...group, ...other });
    await step(undo, other);
    await step(redo, { ...group, ...other });
  });
});

test('changing one move elsewhere makes Undo skip the whole group and take back Size', async () => {
  const group = { drip: false, scatter: false }, left = { scatter: false };
  await visit(menu => [size(menu), switches(menu)], async ({ does, runtime, undo, redo }, step) => {
    await step(() => does.setAll({ size: 6 }, 'Size'), [6, {}]);
    await step(() => does.set('bit', { does: group }, 'Travel'), [6, group]);
    await step(() => runtime.setCompanion('bit', { does: left }), [6, left]);
    await step(undo, [4, left]);
    await step(redo, [6, left]);
  });
});

test('turning one move back on elsewhere makes Redo skip the whole group and restore Size', async () => {
  const group = { drip: false, scatter: false }, outside = { drip: false };
  await visit(menu => [size(menu), switches(menu)], async ({ does, runtime, undo, redo, said }, step) => {
    await step(() => does.set('bit', { does: group }, 'Travel'), [4, group]);
    await step(() => does.setAll({ size: 6 }, 'Size'), [6, group]);
    await step(undo, [4, group]);
    await step(undo, [4, {}]);
    await step(() => runtime.setCompanion('bit', { does: outside }), [4, outside]);
    await step(redo, [6, outside]);
    assert.equal(said.at(-1), t('frame.redone', { what: 'Size' }));
    await step(undo, [4, outside]);
  });
});

test('a skin and its colors go back and on together without taking off a new hat', async () => {
  const paint = { B: false, L: true };
  await visit(menu => [chosen(menu), bit(menu).paint], async ({ does, runtime, undo, redo }, step) => {
    await step(() => does.set('bit', { skin: 'gold', paint }, 'Gold'), [['skin:gold', 'hat:none'], paint]);
    await step(() => runtime.setCompanion('bit', { outfit: { head: 'crown' } }), [['skin:gold', 'hat:crown'], paint]);
    await step(undo, [['skin:original', 'hat:crown'], {}]);
    await step(redo, [['skin:gold', 'hat:crown'], paint]);
  });
});

test('after a skin change elsewhere Undo leaves the skin and colors alone and takes off the earlier hat', async () => {
  const paint = { B: false };
  await visit(menu => [chosen(menu), bit(menu).paint], async ({ press, does, runtime, undo, redo }, step) => {
    await step(() => press(looks, 'hat:crown'), [['skin:original', 'hat:crown'], {}]);
    await step(() => does.set('bit', { skin: 'gold', paint }, 'Gold'), [['skin:gold', 'hat:crown'], paint]);
    await step(() => runtime.setCompanion('bit', { skin: 'rainbow' }), [['skin:rainbow', 'hat:crown'], paint]);
    await step(undo, [['skin:rainbow', 'hat:none'], paint]);
    await step(redo, [['skin:rainbow', 'hat:crown'], paint]);
  });
});

test('taking someone off and bringing them back leaves the tray’s newcomer alone', async () => {
  await visit(onScreen, async ({ press, runtime, undo, redo }, step) => {
    await step(() => press(add, 'put:bit'), []);
    await step(() => runtime.setOnScreen('clawd', true), ['clawd']);
    await step(undo, pair);
    await step(redo, ['clawd']);
  });
});

test('Redo leaves someone on when the tray already took them off and brought them back', async () => {
  await visit(onScreen, async ({ runtime, press, undo, redo }, step) => {
    await step(() => press(add, 'put:bit'), []);
    await step(undo, ['bit']);
    await step(() => runtime.setOnScreen('bit', false), []);
    await step(() => runtime.setOnScreen('bit', true), ['bit']);
    await step(redo, ['bit']);
  });
});

test('Undo skips a superseded size even if it matches an earlier choice and reaches the hat', async () => {
  await visit(menu => [size(menu), bit(menu).outfit.head], async ({ runtime, does, press, undo, redo }, step) => {
    await step(() => press(looks, 'hat:crown'), [4, 'crown']);
    await step(() => does.setAll({ size: 6 }, 'Size'), [6, 'crown']);
    await step(() => does.setAll({ size: 7 }, 'Size'), [7, 'crown']);
    await step(() => runtime.setOptions({ size: 6 }), [6, 'crown']);
    await step(undo, [6, 'none']);
    await step(redo, [6, 'crown']);
  });
});

test('Undo after deletion never brings the deleted companion back or changes its neighbor', async () => {
  await visit(onScreen, async ({ runtime, does, undo, redo, said }, step) => {
    await runtime.addDesign({ ...designs.bit, id: MINE });
    await runtime.setOnScreen(MINE, true);
    await does.put(MINE, false);
    assert.deepEqual(runtime.getOptions().companions, ['bit']);
    runtime.removeDesign(MINE);
    await step(undo, ['bit']);
    assert.equal(said.at(-1), t('frame.nothingToUndo'));
    await step(redo, ['bit']);
    assert.ok(!runtime.getCompanions().includes(MINE));
  });
});

test('what was chosen for one that goes and comes back waits for it: its click, its hat and its size', async () => {
  const read = ({ runtime, opens }) => (runtime.inspect.all[MINE] ? [runtime.getCompanion(MINE).size, runtime.getCompanion(MINE).outfit.head, opens.of(MINE)] : null), mine = { ...designs.bit, id: MINE };
  await visit(() => 0, async menu => {
    const { runtime, does, opens, observe, undo, press } = menu;
    await runtime.addDesign(mine);
    observe();
    const was = read(menu), sees = async want => { await setImmediate(); observe(); assert.deepEqual(read(menu), want); };
    does.set(MINE, { size: 1 }, 'Size'); observe();
    does.set(MINE, { outfit: { head: 'crown' } }, 'Hat'); observe();
    press(clicks, `clicks:${MINE}`); observe();
    const [size, head, click] = read(menu);
    assert.ok(size !== was[0] && head !== was[1] && click !== was[2]);
    const its = opens.saved();
    runtime.removeDesign(MINE);
    opens.restore({ rule: its.rule, own: {} });              // (what the host has of it goes with it, and comes back with it)
    await sees(null);
    await undo();
    await sees(null);
    await runtime.addDesign(mine);
    opens.restore(its);
    await sees([size, head, click]);
    await undo(); await sees([size, head, was[2]]);
    await undo(); await sees([size, was[1], was[2]]);
    await undo(); await sees(was);
  });
});

test('a new choice after Undo ends Redo, and repeated trips back and forth keep the choice', async () => {
  await visit(chosen, async ({ press, undo, redo }, step) => {
    const before = ['skin:original', 'hat:none'], after = ['skin:original', 'hat:crown'];
    await step(() => press(looks, 'skin:gold'), ['skin:gold', 'hat:none']);
    await step(undo, before);
    await step(() => press(looks, 'hat:crown'), after);
    await step(redo, after);
    for (let i = 0; i < 5; i++) { await step(undo, before); await step(redo, after); }
  });
});

test('opening pages, filtering, searching, sorting by who is on screen, folding moves and Show me add no step', async () => {
  await visit(size, async ({ page, does, press, shown, undo, redo }, step) => {
    await step(() => does.setAll({ size: 6 }, 'Size'), 6);
    does.runtime.setOptions({ companions: ['clawd'] });
    press(add, 'kind:group:Originals');
    page(add).find.oninput({ currentTarget: { value: 'bit' } });
    assert.ok(page(add)['put:bit']);
    assert.ok(!page(add)['put:clawd']);
    assert.deepEqual(Object.keys(page(clicks)).filter(name => name.startsWith('clicks:')), ['clicks:clawd', 'clicks:bit']);
    press(moves, 'moves:travel');
    await press(everyone, 'show:bugs');
    assert.equal(shown.length, 1);
    await step(undo, 4);
    await step(redo, 6);
  });
});

test('asking for snow now leaves the last Undo for the size change', async () => {
  await visit(size, async ({ runtime, does, press, shown, undo, redo }, step) => {
    runtime.setOptions({ alive: true, weather: { kind: 'snow', started: 0 } });   // (paused, nothing snows)
    await step(() => does.setAll({ size: 5 }, 'Size'), 5);
    press(everyone, 'weather.fold');
    press(everyone, 'weather.now');
    assert.deepEqual(shown, [true]);
    await step(undo, 4);
    await step(redo, 5);
  });
});

test('a refused switch leaves its old value and Undo goes straight to the earlier change', async () => {
  await visit(menu => [onScreen(menu), size(menu)], async ({ does, press, undo, redo }, step) => {
    await step(() => does.setAll({ size: 6 }, 'Size'), [['bit'], 6]);
    await step(() => press(add, 'put:clawd'), [['bit'], 6]);
    await step(undo, [['bit'], 4]);
    await step(redo, [['bit'], 6]);
  }, { putOnScreen: async () => false });
});

function refuseWrite(store, refused, press) {
  store.set = (key, value) => {
    if (key === refused) throw new Error('Full');
    Map.prototype.set.call(store, key, value);
  };
  try { return press(); } finally { delete store.set; }
}

test('an unsaved hat stays on for this visit and has its own Undo and Redo', async () => {
  const store = initial(), gold = ['skin:gold', 'hat:none'], crowned = ['skin:gold', 'hat:crown'];
  await visit(chosen, async ({ press, undo, redo }, step) => {
    await step(() => press(looks, 'skin:gold'), gold);
    await step(() => refuseWrite(store, 'companion.bit', () => press(looks, 'hat:crown')), crowned, gold);
    await step(undo, gold);
    await step(redo, crowned);
    await step(undo, gold);
    await step(undo, ['skin:original', 'hat:none']);
  }, { store });
});

// One object per press. Changing any of its choices elsewhere drops the whole step.
function model() {
  const now = { size: 4, bit: true, clawd: false, level: null, scale: 0, color: 'sky', drip: true, scatter: true };
  const past = [], future = [];
  let savedColor = now.color;
  const before = change => Object.fromEntries(Object.keys(change).map(field => [field, now[field]]));
  function apply([what, field, value]) {
    let change;
    if (what === 'undo' || what === 'redo') {
      const [from, to] = what === 'undo' ? [past, future] : [future, past];
      change = from.pop();
      if (change) to.push(before(change));
      else change = {};
    } else {
      change = field === 'travel' ? { drip: !now.drip, scatter: !now.scatter } : { [field]: value };
      if (what === 'outside' && now[field] !== value) {
        for (const list of [past, future]) for (let i = list.length - 1; i >= 0; i--) {
          if (Object.hasOwn(list[i], field)) list.splice(i, 1);
        }
      } else if (Object.keys(change).some(key => now[key] !== change[key])) {
        past.push(before(change));
        future.length = 0;
      }
    }
    Object.assign(now, change);
    if ('color' in change && what !== 'unsaved') savedColor = now.color;
    return [{ ...now }, { ...now, color: savedColor }];
  }
  return apply;
}

function choices(menu) {
  const companions = onScreen(menu), one = bit(menu);
  return { size: size(menu), bit: companions.includes('bit'), clawd: companions.includes('clawd'),
    level: one.activity, scale: one.size, color: menu.does.look.color, drip: one.does.drip ?? true, scatter: one.does.scatter ?? true };
}

function act({ runtime, does, undo, redo }, [what, field, value], store) {
  if (what === 'undo') return undo();
  if (what === 'redo') return redo();
  const out = what === 'outside';
  if (what === 'unsaved') return refuseWrite(store, 'panel.color', () => does.setLook('color', value, 'Color'));
  if (field === 'travel') {
    const { drip = true, scatter = true } = runtime.getCompanion('bit').does;
    return does.set('bit', { does: { drip: !drip, scatter: !scatter } }, 'Travel');
  }
  if (field === 'drip' || field === 'scatter') {
    return runtime.setCompanion('bit', { does: { ...runtime.getCompanion('bit').does, [field]: value } });
  }
  if (field === 'size') return out ? runtime.setOptions({ size: value }) : does.setAll({ size: value }, 'Size');
  if (field === 'color') return out ? runtime.setPreference('panel.color', value) : does.setLook('color', value, 'Color');
  if (pair.includes(field)) return out ? runtime.setOnScreen(field, value) : does.put(field, value);
  const patch = field === 'level' ? { activity: value } : { size: value };
  return out ? runtime.setCompanion('bit', patch) : does.set('bit', patch, field);
}

async function play(sequence) {
  const apply = model(), store = initial();
  store.set('panel.color', 'sky');
  await visit(choices, async (menu, step) => {
    for (const action of sequence) await step(() => act(menu, action, store), ...apply(action));
  }, { store });
}

// Nine presses are few enough to try every shorter subsequence, shortest first.
function* shorter(sequence, length, start = 0) {
  if (!length) { yield []; return; }
  for (let i = start; i <= sequence.length - length; i++) {
    for (const rest of shorter(sequence, length - 1, i + 1)) yield [sequence[i], ...rest];
  }
}

async function failure(sequence) {
  try { await play(sequence); } catch (error) { return error; }
}

test('random choices, Undo, Redo and changes elsewhere agree with the choices saved at each press', async () => {
  const seed = 127041, random = randomFrom(seed), pick = list => list[Math.floor(random() * list.length)];
  const values = { size: [3, 5, 6], bit: [true, false], clawd: [true, false], level: ['still', 'calm', null], scale: [-1, 0, 1], color: ['mint', 'rose', 'sky'] };
  for (let run = 0; run < 320; run++) {
    const sequence = Array.from({ length: 9 }, () => {
      const what = pick(['press', 'press', 'press', 'travel', 'outside', 'outside', 'switch', 'unsaved', 'undo', 'undo', 'redo']);
      if (what === 'undo' || what === 'redo') return [what];
      if (what === 'travel') return ['press', 'travel'];
      if (what === 'switch') return ['outside', pick(['drip', 'scatter']), pick([true, false])];
      if (what === 'unsaved') return [what, 'color', pick(values.color)];
      const field = pick(Object.keys(values));
      return [what, field, pick(values[field])];
    });
    const first = await failure(sequence);
    if (!first) continue;
    function report(part, error) {
      throw new Error(`Seed ${seed}, run ${run}: ${JSON.stringify(part)}\n${error.message}`, { cause: error });
    }
    for (let n = 1; n < sequence.length; n++) for (const part of shorter(sequence, n)) {
      const error = await failure(part);
      if (error) report(part, error);
    }
    report(sequence, first);
  }
});
