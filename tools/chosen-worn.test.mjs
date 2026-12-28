// What somebody chose to wear stays chosen: a hat, clothes and the parachute's pattern, chosen, taken off or undone while the companion has
// something else on for a while (asleep, dancing, robbed or a robber, in armor it found), or its hat gone for one, and those that aren't here at all. With the real
// runtime, and what it saves read again by the next one.
//   node --test tools/chosen-worn.test.mjs
import { live } from './lib/live.mjs';
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { app, closeLeft, open } from './lib/events-outside.mjs';
import { design, PaintedCanvas, startLive } from './live-runtime.mjs';
import { testDesign } from './skin/test-design.mjs';

const { sleep, hooks } = await import('../engine/acts.js');
const { heightOf } = await import('../engine/companion.js');
const { hatOn } = await import('../engine/outfits.js');
const { borrow } = await import('../engine/abilities/pickpocket.js');
const { default: showDance } = await import('../engine/abilities/softshoe.js');
const { trick } = await import('../engine/abilities/leaftrick.js');
const { applySettings, settingsOf, wearForNow, wornOf } = await import('../engine/settings.js');
const { inSkin, layOver } = await import('../engine/look-over.js'), { drawPortrait } = await import('../ui/draw-portrait.js');
const { createChanges } = await import('../ui/menu/changes.js'), { createHistory } = await import('../ui/menu/history.js');
afterEach(closeLeft);

const NONE = { body: 'none', head: 'none' }, WHO = 'clawd', KEY = `companion.${WHO}`, FIRST = { outfit: { body: 'suit', head: 'crown' }, parachute: { pattern: 'dots' } };
const menuOf = runtime => createChanges({ runtime, around: {}, history: createHistory({}), say() {}, redraw() {} });

const steals = world => hooks.playWith(world.me('raccoon'), [world.me(WHO)], ([gR, gF]) => borrow(gR, gF));

// ---------- something else on for a while ----------
// who: whose hat it is about. begin(world): it starts. on: what is on its head meanwhile. finish(world): it may end by itself now.
const MOMENTS = {
  'a nap': { ids: [WHO], on: 'nightcap', begin(world) { world.awake = false; world.runtime.commands.run(world.me(WHO), g => sleep(g, () => world.awake, { bed: false, minMs: 0 })); }, isOn: me => me.sleeping, finish(world) { world.awake = true; } },
  'a dance': { ids: [WHO], on: 'tophat', begin(world) { world.runtime.commands.run(world.me(WHO), g => showDance.idle(g)); } },
  'a theft': { ids: [WHO, 'raccoon'], on: 'none', begin(world) { assert.ok(steals(world)); }, isOn: (me, world) => me.outfit.head === 'none' && world.me('raccoon').outfit.head === 'crown' },
  'a theft of its own': { ids: ['raccoon', WHO], who: 'raccoon', on: 'tophat', begin(world) { world.runtime.setCompanion(WHO, { outfit: { head: 'tophat' } }); assert.ok(steals(world)); } },
  'a sleep as a grin': { ids: ['cheshire-cat'], who: 'cheshire-cat', on: 'none', begin(world) { world.awake = false; world.runtime.commands.run(world.me('cheshire-cat'), g => sleep(g, () => world.awake, { minMs: 3000 })); }, isOn: me => /^grin/.test(me.pose.variant), finish(world) { world.awake = true; } },
  'a trick as a friend': { ids: ['kitsune', WHO], who: 'kitsune', on: 'none', begin(world) { world.runtime.commands.runPair(world.me('kitsune'), world.me(WHO), (g, gF) => trick(g, gF)); } },
};
const CHOICES = {
  'something else': { does: menu => menu({ outfit: { body: 'cape', head: 'party' }, parachute: { pattern: 'stripes' } }), want: { body: 'cape', head: 'party', pattern: 'stripes' } },
  'nothing at all': { does: menu => menu({ outfit: { body: 'none', head: 'none' }, parachute: { pattern: 'plain' } }), want: { body: 'none', head: 'none', pattern: 'plain' } },
  'something else, and an Undo': { async does(menu, undo) { menu({ outfit: { body: 'cape', head: 'party' }, parachute: { pattern: 'stripes' } }); await undo(); }, want: { body: 'suit', head: 'crown', pattern: 'dots' } },
  'something else twice, and one Undo': { async does(menu, undo) { menu({ outfit: { body: 'cape', head: 'party' } }); menu({ outfit: { head: 'fedora' } }); await undo(); }, want: { body: 'cape', head: 'party', pattern: 'dots' } },
};
const ENDS = {
  'to its end': { end(world, moment) { moment.finish?.(world); } },
  'cut short': { end(world, moment, me) { world.runtime.commands.run(me, async () => {}); } },
  'hidden and back': { async end(world, moment, me) { const { id } = me.design; world.runtime.setOnScreen(id, false); await world.play(300); world.runtime.setCompanion(id, { size: 1 }); world.runtime.setOnScreen(id, true); } },
};
for (const [name, moment] of Object.entries(MOMENTS)) for (const [what, choice] of Object.entries(CHOICES)) for (const [how, { end }] of Object.entries(ENDS)) {
  test(`${what}, chosen during ${name} that goes ${how}: it is chosen at once, on it afterwards, and there after a restart`, async () => {
    const saved = new Map(), storage = { get: key => saved.get(key) ?? null, set: (key, value) => { saved.set(key, String(value)); } }, id = moment.who ?? WHO, want = { ...choice.want };
    if (!(await wears(id)).includes('body')) want.body = 'none';
    const chosen = runtime => { const { outfit, parachute } = runtime.getCompanion(id); return { ...outfit, pattern: parachute.pattern }; }, wearing = me => ({ ...me.outfit, pattern: me.parachute.pattern });
    const world = await live(moment.ids, { storage });
    try {
      const { runtime } = world, me = world.me(id), menu = menuOf(runtime);
      runtime.setCompanion(id, FIRST);
      await world.until(() => moment.ids.every(id => world.me(id).idle));
      moment.ids.forEach((id, i) => world.place(id, 'window', 600 + 260 * i));
      await world.frame();
      moment.begin(world);
      await world.until(() => (moment.isOn ? moment.isOn(me, world) : me.outfit.head === moment.on));
      await choice.does(partial => menu.set(id, partial, 'It'), () => menu.undo());
      assert.deepEqual(chosen(runtime), want, 'the menu shows it at once');
      assert.equal(me.outfit.head, moment.on, 'what it has on for now stays on');
      assert.equal(me.parachute.pattern, want.pattern);
      runtime.setCompanion(id, { size: 1 });
      await end(world, moment, me);
      await world.until(() => moment.ids.every(id => world.me(id).idle));
      assert.deepEqual([wearing(me), chosen(runtime)], [want, want]);
      if (moment.ids.length > 1) { const other = moment.ids.find(other => other !== id); assert.equal(world.me(other).outfit.head, runtime.getCompanion(other).outfit.head, 'the other one has its own'); }
      runtime.setCompanion(id, { size: 2 });
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
    const again = await live([id], { storage });
    try { assert.deepEqual([wearing(again.me(id)), chosen(again.runtime), again.runtime.getCompanion(id).size], [want, want, 2]); } finally { await again.close(); }
  });
}
async function wears(id) { return design(id).outfits ?? []; }

test('what a player skin has put on by itself is no choice, and is taken off by other clothes, not by a hat', async () => {
  const ID = 'skin-gardener', saved = {}, page = async run => {
    const world = await startLive({ designs: { [ID]: testDesign('gardener'), bit: design('bit') }, options: { alive: false, gatherings: 'never', companions: [ID, 'bit'] }, saved });
    try { await world.step(3); await run(world, world.all[ID], menuOf(world.runtime)); assert.deepEqual(world.errors, []); Object.assign(saved, Object.fromEntries(world.saved)); } finally { await world.stop(); }
  };
  await page(async ({ runtime, step }, me, menu) => {
    const chosen = () => runtime.getCompanion(ID).outfit;
    me.over = { key: 'moonarmor' };
    menu.set(ID, { outfit: { head: 'crown' } }, 'Crown');
    await step(3);
    assert.deepEqual([me.over?.key, me.outfit, chosen()], ['moonarmor', { body: 'none', head: 'crown' }, { body: 'none', head: 'crown' }]);
    menu.set(ID, { outfit: { body: 'thornarmor' } }, 'Thorn armor');
    assert.deepEqual([me.over, me.outfit, chosen()], [null, { body: 'thornarmor', head: 'crown' }, { body: 'thornarmor', head: 'crown' }]);
    me.over = { key: 'moonarmor' };
    await menu.undo();
    assert.deepEqual([me.over, me.outfit, chosen()], [null, { body: 'none', head: 'crown' }, { body: 'none', head: 'crown' }]);
    me.over = { key: 'lionarmor' };
    runtime.setCompanion(ID, { size: 1 });
    assert.equal(me.over?.key, 'lionarmor', 'another setting leaves it on');
  });
  await page(({ runtime }, me) => assert.deepEqual([me.over ?? null, me.outfit, runtime.getCompanion(ID).outfit], [null, { body: 'none', head: 'crown' }, { body: 'none', head: 'crown' }]));
});

// ---------- its picture ----------
test('its picture on a website, as on the settings button, shows what was chosen, whatever it has on at that moment', async () => {
  const world = await live([WHO]), me = world.me(WHO), canvas = Object.assign(new PaintedCanvas(), { width: 90, height: 90 });
  const colors = () => { drawPortrait(canvas, me); return [...canvas.getContext('2d').colors].toSorted(); };
  try {
    world.runtime.setCompanion(WHO, { outfit: { head: 'nightcap' } });
    const asleep = colors();
    world.runtime.setCompanion(WHO, FIRST);
    const chosen = colors();
    assert.notDeepEqual(chosen, asleep);
    wearForNow(me, { head: 'nightcap' });
    assert.deepEqual(colors(), chosen, 'in its nightcap');
    layOver(me, inSkin('blue'));
    assert.deepEqual(colors(), chosen, 'in other colors for a while');
    world.runtime.setCompanion(WHO, { skin: 'blue' });
    assert.notDeepEqual(colors(), chosen);
  } finally { await world.close(); }
});

// ---------- two windows ----------
test('a hat chosen in the menu\'s window while the companion naps in the other one is on it when it wakes, and stays when that window saves', async () => {
  const page = { all: [WHO], screen: [WHO], options: { alive: false } }, disk = app();
  let text;
  { const { runtime, close, sent } = await open(app({ [KEY]: '{"outfit":{"head":"crown"}}' }), page);
    runtime.setCompanion(WHO, { outfit: { head: 'party', body: 'cape' }, parachute: { pattern: 'stripes' } });
    await sent(); text = runtime.getPreference(KEY); await close(); }
  disk.kept.set(KEY, '{"outfit":{"head":"crown"}}');
  const { runtime, me, until, hears, sent, errors, close } = await open(disk, page), its = me(WHO);
  let awake = false;
  assert.ok(await until(() => its.idle));
  runtime.commands.run(its, g => sleep(g, () => awake, { bed: false, minMs: 0 }));
  assert.ok(await until(() => its.sleeping));
  hears(KEY, text);
  assert.deepEqual([its.outfit, runtime.getCompanion(WHO).outfit], [{ body: 'cape', head: 'nightcap' }, { body: 'cape', head: 'party' }]);
  runtime.setCompanion(WHO, { size: 1 });
  await sent();
  assert.deepEqual(JSON.parse(disk.kept.get(KEY)).outfit, { body: 'cape', head: 'party' }, 'what this window saves is what was chosen, not the nightcap');
  awake = true;
  assert.ok(await until(() => its.idle));
  assert.deepEqual([its.outfit, its.parachute.pattern, errors], [{ body: 'cape', head: 'party' }, 'stripes', []]);
  await close();
});

// ---------- chosen, and not here ----------
const GONE = { outfit: { body: 'spacesuit', head: 'halo' }, parachute: { color: 'match', pattern: 'stars' } };
test('a hat, clothes and a pattern that aren\'t here stay chosen and saved, and nothing of them is on it', async () => {
  const saved = new Map([[KEY, JSON.stringify(GONE)]]), storage = { get: key => saved.get(key) ?? null, set: (key, value) => { saved.set(key, String(value)); } }, kept = () => { const { outfit, parachute } = JSON.parse(saved.get(KEY)); return { outfit, parachute }; };
  const world = await live([WHO, 'raccoon', 'bit'], { storage });
  try {
    const { runtime } = world, me = world.me(WHO), bare = { head: me.outfit.head, high: heightOf(me) }, { outfit, parachute } = runtime.getCompanion(WHO), { outfit: here, pattern } = wornOf(me);
    assert.deepEqual([{ outfit, parachute }, { here, pattern }], [GONE, { here: NONE, pattern: 'plain' }]);
    assert.deepEqual([me.outfit, me.parachute, hatOn(me, null)], [NONE, { color: 'match', pattern: 'plain' }, 'none']);
    runtime.setCompanion(WHO, { outfit: NONE });
    assert.deepEqual([heightOf(me), me.outfit.head], [bare.high, bare.head], 'it is as tall as with nothing on');
    runtime.setCompanion(WHO, GONE);
    // It naps in a nightcap, and has nothing on its head again after it.
    await world.until(() => [WHO, 'raccoon'].every(id => world.me(id).idle));
    world.place(WHO, 'window', 600); world.place('raccoon', 'window', 860);
    let awake = false;
    runtime.commands.run(me, g => sleep(g, () => awake, { bed: false, minMs: 0 }));
    await world.until(() => me.sleeping);
    assert.equal(me.outfit.head, 'nightcap');
    awake = true;
    await world.until(() => me.idle);
    assert.deepEqual(me.outfit, NONE);
    // There is no hat to steal.
    world.place(WHO, 'window', 600);
    assert.ok(steals(world));
    let hat = false;
    await world.until(() => !me.idle);
    await world.until(() => { hat ||= world.me('raccoon').outfit.head !== 'none' || me.wornForNow !== null; return world.me('raccoon').idle && me.idle; });
    assert.equal(hat, false);
    runtime.setCompanion(WHO, { size: 1 });
    assert.deepEqual(kept(), GONE);
    // What is chosen in its place counts, and an Undo has it chosen again.
    const menu = menuOf(runtime);
    menu.set(WHO, { outfit: { head: 'crown' }, parachute: { pattern: 'dots' } }, 'Crown');
    assert.deepEqual([me.outfit.head, me.parachute.pattern, kept().outfit.head], ['crown', 'dots', 'crown']);
    await menu.undo();
    assert.deepEqual([me.outfit.head, me.parachute.pattern, kept()], ['none', 'plain', GONE]);
    // It goes along to another one.
    runtime.setCompanion('bit', { outfit: { head: 'halo' } });
    assert.deepEqual([runtime.getCompanion('bit').outfit.head, world.me('bit').outfit.head], ['halo', 'none']);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

test('clothes that go with a design and come back with it are on again', async () => {
  const ID = 'skin-gardener', { clothes, ...without } = testDesign('gardener');
  const world = await startLive({ designs: { [ID]: testDesign('gardener'), bit: design('bit') }, options: { alive: false, gatherings: 'never', companions: [ID, 'bit'] } }), { runtime, step, all } = world;
  try {
    await step(3);
    runtime.setCompanion(ID, { outfit: { body: 'moonarmor' } });
    const now = () => [all[ID].outfit.body, runtime.getCompanion(ID).outfit.body];
    assert.deepEqual(now(), ['moonarmor', 'moonarmor']);
    await runtime.replaceDesign(ID, without);
    await step(3);
    runtime.setCompanion(ID, { size: 1 });
    assert.deepEqual(now(), ['none', 'moonarmor']);
    await runtime.replaceDesign(ID, testDesign('gardener'));
    await step(3);
    assert.deepEqual([now(), world.errors], [['moonarmor', 'moonarmor'], []]);
  } finally { await world.stop(); }
});

test('only a name can be chosen, and only in a place the design has', async () => {
  const world = await live([WHO]);
  try {
    const me = world.me(WHO);
    for (const wrong of ['constructor', '__proto__', 'toString', 'halo ', '-halo', '', 'x'.repeat(41), 7, true, null, undefined, ['crown'], { toString: () => 'crown' }]) {
      applySettings(me, { outfit: { body: wrong, head: wrong }, parachute: { pattern: wrong } });
      assert.deepEqual([settingsOf(me).outfit, settingsOf(me).parachute.pattern, wornOf(me).outfit], [NONE, 'plain', NONE], String(JSON.stringify(wrong)));
    }
    me.design = { ...me.design, outfits: ['head'] };
    applySettings(me, GONE);
    assert.deepEqual(settingsOf(me).outfit, { body: 'none', head: 'halo' });
  } finally { await world.close(); }
});

// ---------- one place for it ----------
test('only settings.js puts something on a companion or takes it off', () => {
  // (companion.js tries whether it would fit in with a hat on, and puts back what was on. `c` is a double that a move draws.)
  const root = new URL('../', import.meta.url), files = ['engine', 'runtime'].flatMap(folder => readdirSync(new URL(folder, root), { recursive: true }).filter(name => name.endsWith('.js')).map(name => `${folder}/${name}`)), found = [];
  for (const file of files) {
    const text = readFileSync(new URL(file, root), 'utf8');
    if (/\brestoreHead\b/.test(text)) found.push(`${file}: restoreHead (wearForNow and wearChosen in engine/settings.js)`);
    if (['engine/settings.js', 'engine/companion.js'].includes(file)) continue;
    for (const [line] of text.matchAll(/.*\.(?:outfit|parachute)(?:\.\w+)?\s*=(?![=>]).*/g)) if (!/\bc\.outfit\s*=/.test(line)) found.push(`${file}: ${line.trim().slice(0, 100)}`);
  }
  assert.deepEqual(found, []);
});
