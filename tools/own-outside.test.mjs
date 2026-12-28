import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { design, startLive } from './live-runtime.mjs';
import { randomFrom } from '../preview/gallery/random.js';

const { cleanOwnSkin } = await import('../engine/own-file.js');
const { tick, animate } = await import('../engine/core.js');
const { clockNow } = await import('../engine/clock.js');
const { sleep, spawnBabies } = await import('../engine/acts.js');
const { travelTo } = await import('../engine/travel.js');
const { FLOOR } = await import('../engine/world.js');
const { turnEvil, calmDown } = await import('../engine/fights.js');
const { coat } = await import('../engine/abilities/paintover.js');
const { seasonOf, turnTo } = await import('../engine/abilities/seasons.js');
const { default: sekhmet } = await import('../engine/abilities/sekhmet.js');
const { designFor } = await import('../engine/abilities.js');

const first = 'my-000000000001', second = 'my-000000000002';
const pink = '#ed188d', mint = '#0deab3', paintColor = '#683eee', inkColor = '#e735f4';
const original = 'original', match = 'match';
const slot = id => 'companion.' + id;

function skin(base, id = first, color = pink, { from, ink = false } = {}) {
  const { body } = base, art = base.skins?.[from]?.body?.art ?? body.art;
  const palette = art ? { ...body.palette, ...base.skins?.[from]?.colors } : base.colors;
  const main = body.main ?? 'body';
  const drawings = art ? { front: { on: art, plain: true } } : {};
  if (ink) {
    let marked = false;
    drawings.front = { on: art, ink: art.map(row => [...row].map(letter => {
      if (marked || letter !== main) return '.';
      marked = true;
      return 'a';
    }).join('')) };
    assert.ok(marked, 'the fixture has one painted square');
  }
  const cleaned = cleanOwnSkin({
    id, name: id === first ? 'Rose' : 'Mint', palette, colors: { [main]: color },
    inks: ink ? { a: inkColor } : {}, drawings, ...(from ? { from } : {}),
  });
  assert.ok(cleaned?.skin, 'the fixture is a readable skin file');
  return cleaned.skin;
}

function baseLook(me) {
  let look = me.look;
  while (look.laid) look = look.laid.under;
  return look;
}

function observed(live, id) {
  const settings = live.runtime.getCompanion(id), me = live.all[id];
  return {
    chosen: [settings.skin ?? original, settings.parachute?.color ?? match],
    worn: [baseLook(me).key, me.parachute.color],
    reported: settings.worn,
    reportsWorn: Object.hasOwn(settings, 'worn'),
    remembered: [me.chosen.skin, me.chosen.chute],
  };
}

function choices(live, id, skinId = original, chuteId = match, wornSkin = skinId, wornChute = chuteId) {
  const reported = wornSkin === skinId && wornChute === chuteId ? undefined : { skin: wornSkin, chute: wornChute, outfit: { body: 'none', head: 'none' }, pattern: 'plain' };
  assert.deepEqual(observed(live, id), {
    chosen: [skinId, chuteId], worn: [wornSkin, wornChute], reported,
    reportsWorn: reported !== undefined, remembered: [skinId, chuteId],
  }, id);
}

function savedChoice(live, id, skinId = original, chuteId = match) {
  const saved = JSON.parse(live.saved.get(slot(id)));
  assert.deepEqual([saved.skin ?? original, saved.parachute?.color ?? match], [skinId, chuteId]);
  assert.equal(Object.hasOwn(saved, 'worn'), false);
  return saved;
}

function healthy(live) {
  assert.deepEqual(live.errors, [], 'runtime errors');
  assert.deepEqual(live.failed(), [], 'failed companions');
}

async function frame(live, n = 1) {
  for (let i = 0; i < n; i++) {
    await live.step();
    healthy(live);
    for (const color of live.canvas.ctx.colors) {
      assert.ok(typeof color === 'string' && /^(#|rgba?\(|hsla?\()/i.test(color), 'unresolved painted color: ' + color);
    }
  }
}

async function until(live, condition, message, limit = 320) {
  for (let i = 0; i < limit && !condition(); i++) await frame(live);
  assert.ok(condition(), message);
}

async function stage(t, bases, options = {}, host = {}) {
  const live = await startLive({
    designs: Object.fromEntries(bases.map(base => [base.id, base])),
    ...host, options: { alive: false, gatherings: 'never', companions: bases.map(base => base.id), ...options },
  });
  live.writes = [];
  const set = live.saved.set.bind(live.saved);
  live.saved.set = (name, value) => {
    live.writes.push(name);
    return set(name, value);
  };
  t.after(() => live.stop());
  await frame(live, 14);
  return live;
}

function give(live, id, skins) {
  const me = live.all[id], before = live.changes.length, writes = live.writes.length;
  const action = me && [me.pose, me.anchor, me.gen, me.x, me.y, me.held, me.sleeping, me.chute];
  live.runtime.setOwn(id, { skins });
  assert.equal(live.writes.length, writes, 'a set of files makes no settings write');
  if (me) {
    assert.equal(live.all[id], me);
    const after = [me.pose, me.anchor, me.gen, me.x, me.y, me.held, me.sleeping, me.chute];
    after.forEach((value, i) => assert.equal(value, action[i], 'setOwn preserves the current action and position'));
  }
  healthy(live);
  return live.changes.slice(before);
}

function ownEvent(changes, id, skins, gone = []) {
  assert.deepEqual(changes.map(change => change.type), ['own']);
  const [event] = changes;
  assert.equal(event.id, id);
  assert.deepEqual(event.gone, gone);
  assert.deepEqual(Object.keys(event.again), skins);
  for (const list of Object.values(event.again)) assert.ok(Array.isArray(list));
  return event;
}

function defer() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

function watchInstall(live, id) {
  const seen = [];
  live.runtime.on('change', event => {
    if ((event.type === 'loaded' && event.ids.includes(id)) || (event.id === id && ['designs', 'own'].includes(event.type))) {
      seen.push({ event, state: live.all[id] ? observed(live, id) : undefined });
    }
  });
  return seen;
}

function bodyColor(me) {
  return baseLook(me).color('@' + (me.design.body.main ?? 'body'), 0, -5, clockNow());
}

async function onPage(t, tint) {
  const base = design('duck');
  const live = await stage(t, [base]);
  const file = skin(base, first, tint);
  return {
    live,
    apply(op, value) {
      if (op === 'files') give(live, 'duck', value ? [file] : []);
      else if (op === 'settings') live.runtime.setCompanion('duck', value);
    },
    async read() {
      await frame(live);
      return { ...observed(live, 'duck'), color: bodyColor(live.all.duck), text: live.saved.get(slot('duck')) };
    },
  };
}

async function otherPage(t) {
  const worker = new Worker(new URL(import.meta.url));
  t.after(() => worker.terminate());
  await once(worker, 'message');
  return async (op, value) => {
    const reply = once(worker, 'message');
    worker.postMessage({ op, value });
    const [{ observation, error }] = await reply;
    assert.equal(error, undefined);
    return observation;
  };
}

function startAction(live, me, move) {
  const run = { started: false, finished: false, completed: false };
  live.runtime.commands.run(me, async g => {
    run.started = true;
    try { await move(g); run.completed = true; }
    finally { run.finished = true; }
  });
  return run;
}

function cancel(live, me) {
  return startAction(live, me, async () => {});
}

function lion(g) {
  const { me } = g;
  return sekhmet.attack(g, { x: me.x + (me.x < 600 ? 90 : -90), y: me.y, foe: me, alive: true, die() {} });
}

function deploy(g) {
  const { me } = g;
  Object.assign(me, { x: 600, y: 180, anchor: null });
  return travelTo({ ledge: FLOOR, dx: 600, rest: 'stand' }, g, 'parachute');
}

function colorMask(look, tag, color) {
  const now = clockNow(), seen = [];
  for (let r = -28; r <= -1; r++) {
    for (const c of [-3, 0, 3]) seen.push(look.color(tag, c, r, now)?.toLowerCase() === color);
  }
  return seen;
}

const effects = [
  {
    title: 'coat', id: 'duck',
    play: g => {
      const state = coat(g.me, 'gold', 900, { has: () => true, color: () => paintColor });
      return animate(660, g, progress => { state.progress = progress; });
    },
    done: me => !me.look.laid,
    mask: me => colorMask(me.look, '@Y', paintColor),
    sawMiddle: me => me.look.coat?.progress > 0 && me.look.coat.progress < 1,
    cut: (live, me) => live.runtime.setCompanion(me.design.id, { skin: first }),
  },
  {
    title: 'winter sweep', id: 'persephone',
    play: g => turnTo(g, 'winter'),
    done: me => seasonOf(me) === 'winter',
    mask: me => colorMask(me.look, '@U', '#b02840'),
    sawMiddle: me => {
      const mask = colorMask(me.look, '@U', '#b02840');
      return mask.some(Boolean) && !mask.every(Boolean);
    },
    cut: cancel,
  },
  {
    title: 'lioness', id: 'bastet',
    play: lion,
    done: me => me.look.key !== 'sekhmet',
    mask: me => me.look.key,
    sawMiddle: me => me.look.key === 'sekhmet',
    cut: cancel,
  },
];

function changeUnder(live, effect, file, expected) {
  const { id } = effect, me = live.all[id];
  const layer = me.look.laid?.layer;
  const mask = layer && effect.mask(me);
  give(live, id, file ? [file] : []);
  choices(live, id, first, match, file ? first : original);
  assert.equal(bodyColor(me).toLowerCase(), expected.toLowerCase(), 'color under the effect');
  assert.equal(me.look.laid?.layer, layer, 'the current layer survives the file change');
  if (layer) assert.deepEqual(effect.mask(me), mask, 'the effect is at the same point after changing the file');
}

if (!isMainThread) {
  const page = await onPage({ after() {} }, mint);
  parentPort.on('message', async ({ op, value }) => {
    try {
      page.apply(op, value);
      parentPort.postMessage({ observation: await page.read() });
    } catch (error) {
      parentPort.postMessage({ error: error.stack });
    }
  });
  parentPort.postMessage('ready');
}

if (isMainThread) {
  test('saved and starting choices survive a missing file, then wear it when it comes', async t => {
    const duck = design('duck'), bit = design('bit'), text = JSON.stringify({ skin: first });
    const live = await stage(t, [duck, bit], { looks: { duck: { skin: 'gold' }, bit: { skin: first } } },
      { saved: { [slot('duck')]: text } });
    choices(live, 'duck', first, match, original);
    choices(live, 'bit', first, match, original);
    assert.equal(live.saved.get(slot('duck')), text);
    assert.equal(live.saved.has(slot('bit')), false);
    const before = live.all.duck.design, cast = [...live.cast], savedDuck = structuredClone(duck);
    const seen = watchInstall(live, 'duck');
    ownEvent(give(live, 'duck', [skin(duck, first, pink, { ink: true })]), 'duck', [first]);
    ownEvent(give(live, 'bit', [skin(bit, first, mint)]), 'bit', [first]);
    assert.deepEqual(seen.map(entry => entry.state.worn), [[first, match]]);
    choices(live, 'duck', first);
    choices(live, 'bit', first);
    assert.equal(live.cast[0], cast[0]);
    assert.equal(live.cast[1], cast[1]);
    assert.notEqual(live.all.duck.design, before);
    assert.deepEqual(duck, savedDuck);
    assert.equal(designFor('duck')().skins[first].colors.Y, pink);
    await frame(live);
    assert.ok(live.painted(pink) && live.painted(mint) && live.painted(inkColor));
  });

  test('deletion, restoration and replacing a choice while its file is missing', async t => {
    const duck = design('duck'), live = await stage(t, [duck]), id = duck.id;
    const rose = skin(duck), green = skin(duck, second, mint);
    live.runtime.setCompanion(id, { skin: first });
    choices(live, id, first, match, original);
    savedChoice(live, id, first);
    let turns = 0;
    live.runtime.commands.run(live.all[id], async g => {
      for (let i = 0; i < 10; i++) { await tick(g); turns++; }
    });
    await frame(live);
    ownEvent(give(live, id, [rose, green]), id, [first, second]);
    choices(live, id, first);
    await frame(live);
    assert.ok(live.painted(pink));
    const fitted = live.all[id].design;
    assert.deepEqual(give(live, id, structuredClone([rose, green])), []);
    assert.equal(live.all[id].design, fitted);
    ownEvent(give(live, id, [green, rose]), id, [second, first]);
    choices(live, id, first);
    ownEvent(give(live, id, [green]), id, [second]);
    choices(live, id, first, match, original);
    await frame(live);
    assert.ok(!live.painted(pink));
    ownEvent(give(live, id, [rose, green]), id, [first, second]);
    choices(live, id, first);
    ownEvent(give(live, id, []), id, []);
    choices(live, id, first, match, original);
    await frame(live, 10);
    assert.equal(turns, 10);
    live.runtime.setCompanion(id, { skin: second });
    choices(live, id, second, match, original);
    savedChoice(live, id, second);
    ownEvent(give(live, id, [rose]), id, [first]);
    choices(live, id, second, match, original);
    ownEvent(give(live, id, [green, rose]), id, [second, first]);
    choices(live, id, second);
    await frame(live);
    assert.ok(live.painted(mint));
  });

  test('two pages relay choices while one lacks the file and each can make a newer choice', async t => {
    const a = await onPage(t, pink), b = await otherPage(t);
    a.apply('files', true);
    a.apply('settings', { skin: first, parachute: { color: first } });
    const left = await a.read();
    assert.deepEqual(left.worn, [first, first]);
    let right = await b('settings', JSON.parse(left.text));
    assert.deepEqual(right.worn, [original, match]);
    assert.deepEqual(right.reported, { skin: original, chute: match });
    right = await b('settings', { size: 1 });
    assert.deepEqual(right.chosen, [first, first]);
    assert.deepEqual(right.remembered, right.chosen);
    assert.equal(JSON.parse(right.text).size, 1);
    a.apply('settings', JSON.parse(right.text));
    assert.deepEqual((await a.read()).worn, [first, first]);
    right = await b('settings', { skin: second });
    assert.deepEqual(right.chosen, [second, first]);
    assert.deepEqual((await a.read()).chosen, [first, first]);
    a.apply('settings', JSON.parse(right.text));
    assert.deepEqual((await a.read()).worn, [original, first]);
    right = await b('files', true);
    assert.deepEqual(right.worn, [original, first]);
    right = await b('settings', { skin: first });
    assert.deepEqual(right.worn, [first, first]);
    assert.equal(right.color, mint);
    a.apply('settings', JSON.parse(right.text));
    assert.equal((await a.read()).color, pink);
  });

  test('remove, hand over two sets, add, replace, and bring back on screen', async t => {
    const duck = design('duck'), id = duck.id, live = await stage(t, [duck]);
    live.runtime.setCompanion(id, { skin: first });
    give(live, id, [skin(duck)]);
    const old = live.all[id], text = live.saved.get(slot(id));
    live.runtime.removeDesign(id);
    assert.throws(() => live.runtime.getCompanion(id));
    assert.ok(!live.cast.includes(old));
    assert.deepEqual(give(live, id, []), []);
    assert.deepEqual(give(live, id, [skin(duck, first, mint)]), []);
    const seen = watchInstall(live, id);
    assert.equal(await live.runtime.addDesign(duck), true);
    assert.deepEqual(seen.map(({ event }) => event.how ?? event.type), ['added', 'own']);
    ownEvent(seen.slice(1).map(({ event }) => event), id, [first]);
    assert.deepEqual(seen[1].state.worn, [first, match]);
    assert.ok(!live.cast.includes(live.all[id]));
    await live.runtime.setOnScreen(id, true);
    choices(live, id, first);
    assert.equal(bodyColor(live.all[id]), mint);
    await frame(live);
    assert.ok(live.painted(mint));
    const added = live.all[id];
    seen.length = 0;
    const revised = { ...duck, name: 'New duck' }, supplied = structuredClone(revised);
    assert.equal(await live.runtime.replaceDesign(id, revised), true);
    assert.equal(seen[0]?.event.how, 'replaced');
    if (seen.length > 1) {
      ownEvent(seen.slice(1).map(({ event }) => event), id, [first]);
      assert.deepEqual(seen[1].state.worn, [first, match]);
    }
    assert.notEqual(live.all[id], added);
    assert.equal(live.all[id].design.name, revised.name);
    assert.deepEqual(revised, supplied);
    choices(live, id, first);
    assert.equal(live.saved.get(slot(id)), text);
    await frame(live);
    assert.ok(live.painted(mint));
  });

  for (const order of ['before load', 'during load', 'unfittable during load', 'removed during load']) {
    test(order + ' uses the newest set for the design that arrives', async t => {
      const duck = design('duck'), id = duck.id, text = JSON.stringify({ skin: first });
      const pending = defer(), called = defer();
      const live = await stage(t, [design('bit')], {}, {
        catalog: [{ id, name: 'Duck' }, { id: 'bit', name: 'Bit' }],
        saved: { [slot(id)]: text },
        load(ids) { called.resolve(ids); return pending.promise; },
      });
      const rose = skin(duck), green = skin(duck, first, mint);
      const other = skin(design('bit'));
      assert.throws(() => live.runtime.getCompanion(id));
      if (order === 'before load') assert.deepEqual(give(live, id, [green]), []);
      const loading = live.runtime.ready([id]).catch(error => error);
      assert.deepEqual(await called.promise, [id]);
      if (order !== 'before load') {
        assert.deepEqual(give(live, id, [rose]), []);
        assert.deepEqual(give(live, id, [order.startsWith('unfittable') ? other : green]), []);
      }
      const seen = watchInstall(live, id);
      if (order.startsWith('removed')) {
        live.runtime.removeDesign(id);
        assert.equal(await live.runtime.addDesign({ ...duck, name: 'Current duck' }), true);
      }
      pending.resolve({ [id]: { ...duck, name: 'Loaded duck' } });
      const result = await loading;
      const gone = order.startsWith('unfittable');
      if (order.startsWith('removed')) {
        assert.equal(live.all[id].design.name, 'Current duck');
        assert.equal(designFor(id)().name, 'Current duck');
        assert.deepEqual(seen.filter(({ event }) => event.type === 'loaded'), []);
      } else {
        assert.ok(!(result instanceof Error), result?.stack);
        assert.deepEqual(seen.map(({ event }) => event.type), ['loaded', 'own']);
      }
      const installed = seen.filter(({ event }) => event.type === 'own');
      ownEvent(installed.map(({ event }) => event), id, [first], gone ? [first] : []);
      assert.deepEqual(installed[0].state.worn, [gone ? original : first, match]);
      choices(live, id, first, match, gone ? original : first);
      assert.equal(live.saved.get(slot(id)), text);
      await live.runtime.setOnScreen(id, true);
      await frame(live);
      assert.equal(live.painted(mint), !gone);
    });
  }

  test('a newer set handed in by the loaded listener is the one the runtime reports', async t => {
    const duck = design('duck'), id = duck.id;
    const live = await stage(t, [design('bit')], {}, {
      catalog: [{ id, name: duck.name }, { id: 'bit', name: 'Bit' }],
      load: async () => ({ [id]: duck }),
      saved: { [slot(id)]: JSON.stringify({ skin: first }) },
    });
    const originalFile = skin(duck), newer = skin(duck, second, mint);
    give(live, id, [originalFile]);
    const reports = [];
    live.runtime.on('change', event => {
      if (event.type === 'loaded' && event.ids.includes(id)) live.runtime.setOwn(id, { skins: [newer] });
      if (event.type === 'own' && event.id === id) {
        reports.push({
          announced: Object.keys(event.again),
          present: Object.keys(live.all[id].design.skins).filter(skinId => skinId.startsWith('my-')),
        });
      }
    });
    await live.runtime.ready([id]);
    choices(live, id, first, match, original);
    await live.runtime.setOnScreen(id, true);
    await frame(live);
    assert.ok(reports.length, 'the installation was reported');
    for (const { announced, present } of reports) assert.deepEqual(announced, present, 'reported skins at the callback');
    assert.deepEqual(reports.at(-1)?.announced, [second], 'the last announcement is for the latest set');
    savedChoice(live, id, first);
  });

  test('replacement fits the waiting files against the new drawing and can restore an older fit', async t => {
    const duck = design('duck'), bit = design('bit'), id = duck.id, live = await stage(t, [duck]);
    live.runtime.setCompanion(id, { skin: first });
    const saved = live.saved.get(slot(id));
    give(live, id, [skin(duck)]);
    choices(live, id, first);
    const replacing = live.runtime.replaceDesign(id, bit);
    give(live, id, [skin(duck, first, mint)]);
    assert.equal(await replacing, true);
    choices(live, id, first, match, original);
    await frame(live);
    assert.ok(live.painted(bit.body.palette.B));
    assert.ok(!live.painted(pink) && !live.painted(mint));
    assert.equal(await live.runtime.replaceDesign(id, duck), true);
    choices(live, id, first);
    await frame(live);
    assert.ok(live.painted(mint));
    assert.equal(live.saved.get(slot(id)), saved);
  });

  test('a sleeping companion stays asleep and a held companion follows the same pointer', async t => {
    const duck = design('duck'), id = duck.id, live = await stage(t, [duck]), me = live.all[id];
    const rose = skin(duck);
    live.runtime.setCompanion(id, { skin: first });
    let wake = false;
    const nap = startAction(live, me, g => sleep(g, () => wake, { bed: false, minMs: 0 }));
    await until(live, () => me.sleeping, 'Duck falls asleep');
    give(live, id, [rose]);
    choices(live, id, first);
    await frame(live);
    assert.ok(me.sleeping && live.painted(pink));
    wake = true;
    await until(live, () => nap.finished, 'Duck wakes up on its own');
    assert.ok(nap.completed && !me.sleeping);
    live.runtime.commands.hold(id, { x: 400, y: 450, pointerId: 7 });
    await until(live, () => me.held, 'the pointer has picked Duck up');
    give(live, id, []);
    choices(live, id, first, match, original);
    live.input({ type: 'move', x: 440, y: 460, pointerId: 7 });
    await until(live, () => me.x === 440 && me.held, 'Duck follows the pointer after the file goes');
    live.input({ type: 'up', x: 440, y: 460, pointerId: 7 });
    await until(live, () => !me.held, 'the same pointer can release Duck');
    savedChoice(live, id, first);
  });

  test('a deployed parachute follows its missing, restored and deleted color independently of the body', async t => {
    const duck = design('duck'), id = duck.id, live = await stage(t, [duck]);
    const rose = skin(duck), green = skin(duck, second, mint);
    live.runtime.setCompanion(id, { skin: first, parachute: { color: second, pattern: 'stripes' } });
    give(live, id, [rose]);
    choices(live, id, first, second, first, match);
    const saved = live.saved.get(slot(id));
    assert.equal(savedChoice(live, id, first, second).parachute.pattern, 'stripes');
    const me = live.all[id];
    const flight = startAction(live, me, deploy);
    await until(live, () => me.chute >= 0.7, 'the parachute opens');
    const height = me.y;
    assert.ok(live.painted(pink));
    assert.ok(!live.painted(mint));
    give(live, id, [rose, green]);
    choices(live, id, first, second);
    await frame(live);
    assert.ok(live.painted(mint), 'only the canopy can have this color');
    give(live, id, [rose]);
    choices(live, id, first, second, first, match);
    await frame(live);
    assert.ok(!live.painted(mint));
    assert.ok(me.chute > 0 && me.y > height, 'the same flight continued');
    await until(live, () => flight.finished, 'the companion lands');
    assert.ok(flight.completed && me.chute === 0 && me.anchor);
    assert.equal(live.saved.get(slot(id)), saved);
  });

  test('babies already out and babies born during a file change wear the current skin', async t => {
    const clawd = design('clawd'), id = clawd.id, live = await stage(t, [clawd]), me = live.all[id];
    live.runtime.setCompanion(id, { skin: first });
    const rose = skin(clawd), green = skin(clawd, first, mint);
    const born = startAction(live, me, spawnBabies);
    await until(live, () => me.babies.length === 1, 'a first baby is born');
    const eldest = me.babies[0].c;
    const event = ownEvent(give(live, id, [rose]), id, [first]);
    assert.deepEqual(event.again[first], []);
    choices(live, id, first);
    assert.equal(eldest.design, me.design);
    assert.equal(bodyColor(eldest), pink);
    await until(live, () => born.finished, 'the rest are born');
    assert.ok(born.completed && me.babies.length > 1);
    const children = me.babies.map(baby => baby.c);
    for (const [files, worn, color] of [[[], original, clawd.colors.body], [[green], first, mint]]) {
      give(live, id, files);
      choices(live, id, first, match, worn);
      for (const child of children) {
        assert.equal(child.design, me.design);
        assert.equal(child.look.key, worn);
        assert.equal(bodyColor(child).toLowerCase(), color.toLowerCase());
      }
      await frame(live);
      assert.deepEqual(me.babies.map(baby => baby.c), children);
    }
    savedChoice(live, id, first);
  });

  test('evil eyes remain over a replacement skin while its body changes color', async t => {
    const bit = design('bit'), id = bit.id, live = await stage(t, [bit]), me = live.all[id];
    live.runtime.setCompanion(id, { skin: first, activity: 'background' });
    give(live, id, [skin(bit)]);
    live.runtime.setOptions({ alive: true });
    let transformed = false;
    startAction(live, me, async g => {
      await turnEvil(g);
      transformed = true;
      while (true) await tick(g);
    });
    await until(live, () => transformed, 'the evil transformation finishes');
    assert.ok(me.evil);
    const spell = me.evil;
    for (const [files, worn, color] of [[[], original, bit.body.palette.B], [[skin(bit, first, mint)], first, mint]]) {
      give(live, id, files);
      choices(live, id, first, match, worn);
      assert.equal(me.evil, spell);
      await frame(live, 3);
      assert.ok(live.painted(color));
      assert.ok(live.painted(bit.evil.colors.K) || live.painted(bit.evil.colors.K.toLowerCase()), 'the evil eyes are still drawn');
    }
    const calm = startAction(live, me, calmDown);
    await until(live, () => calm.finished, 'Bit calms down');
    assert.ok(calm.completed && !me.evil);
    choices(live, id, first);
    assert.ok(live.painted(mint));
    savedChoice(live, id, first);
  });

  for (const effect of effects) {
    test(effect.title + ' continues while the files change at every frame', async t => {
      const base = design(effect.id), live = await stage(t, [base]), me = live.all[effect.id];
      live.runtime.setCompanion(effect.id, { skin: first });
      const rose = skin(base), green = skin(base, first, mint);
      const plain = base.body.palette[base.body.main].toLowerCase();
      const files = [[rose, pink], [null, plain], [green, mint]];
      const run = startAction(live, me, effect.play);
      let n = 0, middle = false;
      do {
        assert.ok(n < 230, 'the move and its layer finish');
        const [file, color] = files[n++ % files.length];
        changeUnder(live, effect, file, color);
        await frame(live);
        middle ||= effect.sawMiddle(me);
      } while (!run.finished || !effect.done(me));
      assert.ok(run.completed && middle, 'the move entered the effect and ran to completion');
      changeUnder(live, effect, green, mint);
      await frame(live);
      assert.ok(live.painted(mint));
      savedChoice(live, effect.id, first);
      if (effect.id === 'persephone') {
        assert.equal(seasonOf(me), 'winter');
        const thaw = startAction(live, me, g => turnTo(g, 'spring'));
        for (let i = 0; !thaw.finished; i++) {
          assert.ok(i < 230, 'spring returns');
          const [file, color] = files[i % files.length];
          changeUnder(live, effect, file, color);
          await frame(live);
        }
        assert.ok(thaw.completed);
        assert.equal(seasonOf(me), 'spring');
        const winter = startAction(live, me, effect.play);
        await until(live, () => winter.finished, 'winter returns');
        assert.equal(seasonOf(me), 'winter');
        const springOnly = skin(base, first, pink, { from: 'kore' });
        give(live, effect.id, [springOnly]);
        choices(live, effect.id, first);
        assert.equal(seasonOf(me), 'spring');
        await frame(live);
        assert.ok(live.painted(pink));
      }
    });

    test(effect.title + ' can be cut at each frame and still reveal the newest skin', async t => {
      const base = design(effect.id), live = await stage(t, [base]), me = live.all[effect.id];
      const rose = skin(base), green = skin(base, first, mint);
      live.runtime.setCompanion(effect.id, { skin: first });
      give(live, effect.id, [rose]);
      const full = startAction(live, me, effect.play);
      let length = 0;
      while (!full.finished || !effect.done(me)) {
        assert.ok(length++ < 230, 'the move and layer have a finite duration');
        await frame(live);
      }
      for (let cut = 0; cut <= length; cut++) {
        try {
          live.runtime.setCompanion(effect.id, { skin: first });
          give(live, effect.id, [rose]);
          const run = startAction(live, me, effect.play);
          await frame(live, cut);
          changeUnder(live, effect, green, mint);
          if (effect.title === 'coat') cancel(live, me);
          effect.cut(live, me);
          await frame(live, 3);
          if (effect.title === 'coat') assert.ok(!me.look.coat, 'the coat is off');
          else assert.ok(run.finished || !run.started);
          assert.notEqual(me.look.key, 'sekhmet');
          if (effect.id === 'persephone') {
            const mask = effect.mask(me);
            assert.ok(mask.every(winter => winter === (seasonOf(me) === 'winter')), 'the season no longer sweeps');
          }
          choices(live, effect.id, first);
          assert.equal(bodyColor(me), mint);
          savedChoice(live, effect.id, first);
        } catch (error) {
          throw new Error(effect.title + ' after ' + cut + ' frames', { cause: error });
        }
      }
    });
  }

  test('seeded order of settings, files, loads, actions and cuts across two pages', async t => {
    const seed = Number(process.env.OWN_SEED ?? 540021);
    assert.ok(Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff, 'OWN_SEED is an unsigned 32-bit integer');
    const random = randomFrom(seed), pick = list => list[Math.floor(random() * list.length)];
    const ids = ['duck', 'bit', 'clawd', 'persephone', 'bastet', 'paint'];
    const late = 'paint', gate = defer();
    const bases = Object.fromEntries(ids.map(id => [id, design(id)]));
    const live = await stage(t, ids.slice(0, -1).map(id => bases[id]), {}, {
      catalog: ids.map(id => ({ id, name: bases[id].name })),
      load: () => gate.promise,
    });
    const remote = await otherPage(t);
    const state = Object.fromEntries(ids.map(id => [id, { present: id !== late, skin: original, chute: match, files: [] }]));
    const files = Object.fromEntries(ids.map(id => [id, [skin(bases[id]), skin(bases[id], second, mint)]]));
    const trace = [];
    let loading, supplied = false, remoteText, remoteSkin = original, remoteChute = match, remoteFile = false;
    const current = id => state[id];
    function choose(id, patch) {
      const state = current(id);
      live.runtime.setCompanion(id, patch);
      state.skin = patch.skin ?? state.skin;
      state.chute = patch.parachute?.color ?? state.chute;
      state.text = live.saved.get(slot(id));
      savedChoice(live, id, state.skin, state.chute);
    }
    function install(id, next) {
      const state = current(id);
      give(live, id, next);
      state.files = next.map(file => file.id);
    }
    async function atRemote(op, value) {
      const result = await remote(op, value);
      const worn = remoteSkin === first && remoteFile ? first : original;
      const canopy = remoteChute === first && remoteFile ? first : match;
      assert.deepEqual(result.chosen, [remoteSkin, remoteChute]);
      assert.deepEqual(result.remembered, result.chosen);
      assert.deepEqual(result.worn, [worn, canopy]);
      assert.deepEqual(result.reported, worn === remoteSkin && canopy === remoteChute ? undefined : { skin: worn, chute: canopy });
      if (op === 'files') assert.equal(result.text, remoteText);
      else {
        remoteText = result.text;
        const saved = JSON.parse(remoteText);
        assert.deepEqual([saved.skin ?? original, saved.parachute?.color ?? match], [remoteSkin, remoteChute]);
      }
    }
    function check() {
      for (const id of ids) {
        const { present, skin, chute, files, text } = current(id);
        assert.equal(live.saved.get(slot(id)), text, 'saved settings for ' + id);
        if (present) {
          choices(live, id, skin, chute, files.includes(skin) ? skin : original, files.includes(chute) ? chute : match);
        } else {
          assert.throws(() => live.runtime.getCompanion(id));
        }
      }
    }
    const operations = [
      ...ids.map(id => ['files for ' + id, () => {
        const next = pick([[], [files[id][0]], [files[id][1]], files[id]]);
        trace.push('  files: ' + next.map(file => file.id).join(', '));
        install(id, next);
      }]),
      ...ids.map(id => ['choose for ' + id, () => {
        if (!current(id).present) return;
        const skin = pick([first, second, original]), color = pick([first, second, match]);
        trace.push('  skin ' + skin + ', canopy ' + color);
        choose(id, { skin, parachute: { color } });
      }]),
      ['other page chooses', async () => {
        remoteSkin = pick([first, second, original]);
        trace.push('  chose ' + remoteSkin);
        await atRemote('settings', { skin: remoteSkin });
      }],
      ['other page changes size', () => atRemote('settings', { size: 1 })],
      ['other page toggles file', () => {
        remoteFile = !remoteFile;
        return atRemote('files', remoteFile);
      }],
      ['relay to the other page', async () => {
        if (!current('duck').text) return;
        remoteSkin = current('duck').skin;
        remoteChute = current('duck').chute;
        await atRemote('settings', JSON.parse(current('duck').text));
      }],
      ['relay from the other page', () => { if (remoteText) choose('duck', JSON.parse(remoteText)); }],
      ['request late design', () => { if (!loading) loading = live.runtime.ready([late]); }],
      ['complete late load', async () => {
        if (!loading || supplied) return;
        supplied = true;
        gate.resolve({ [late]: bases[late] });
        await loading;
        current(late).present = true;
        await live.runtime.setOnScreen(late, true);
      }],
      ['replace or add Clawd', async () => {
        const next = { ...bases.clawd, name: 'Clawd ' + trace.length };
        if (current('clawd').present) await live.runtime.replaceDesign('clawd', next);
        else await live.runtime.addDesign(next);
        current('clawd').present = true;
        await live.runtime.setOnScreen('clawd', true);
      }],
      ['remove Clawd', () => {
        if (!current('clawd').present) return;
        live.runtime.removeDesign('clawd');
        current('clawd').present = false;
      }],
      ...effects.map(effect => ['start ' + effect.title, () => startAction(live, live.all[effect.id], effect.play)]),
      ['parachute', () => startAction(live, live.all.duck, deploy)],
      ['babies', () => { if (current('clawd').present) startAction(live, live.all.clawd, spawnBabies); }],
      ['evil', () => { live.runtime.showMe.play('bit', 'fight.evil'); }],
      ['cut a move', () => {
        const id = pick(ids.filter(id => current(id).present));
        trace.push('  cut ' + id);
        cancel(live, live.all[id]);
      }],
      ['take Duck off or put it back', () => live.runtime.setOnScreen('duck', !live.cast.includes(live.all.duck))],
    ];
    try {
      for (let round = 0; round < 8; round++) {
        const remaining = [...operations];
        while (remaining.length) {
          const [[label, act]] = remaining.splice(Math.floor(random() * remaining.length), 1);
          trace.push(label);
          await act();
          const frames = pick([1, 2, 4, 8, 24]);
          trace.push('  advance ' + frames + ' frames');
          await frame(live, frames);
          check();
        }
      }
    } catch (error) {
      throw new Error([
        `Replay: OWN_SEED=${seed} node --test tools/own-outside.test.mjs`,
        ...trace.map((event, i) => (i + 1) + '. ' + event),
      ].join('\n'), { cause: error });
    }
  });
}
