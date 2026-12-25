// Three companions of ours live on by themselves while everything happens to them by chance: animations somebody made come, go,
// are changed, get other names, are picked, switched and throw; skins and sizes change; they are picked up, clicked, put to sleep,
// sent into a duel and off the screen; windows move and close. In every frame: nobody is lost, nothing but a broken animation
// throws, only pictures are on that can be, and what is said to rest does. And: a thousand changes leave nothing behind.
//   node --test tools/own-plays-chance-from-outside.test.mjs          (SEEDS=20 FRAMES=20000 FIRST=100 for more, others)
import { WIDE, HIGH, isSwitched, markedMoments, picksOf, read, renamed, stand } from './lib/marked-plays.mjs';   // (first: it brings what the engine needs of a page)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as breathe } from 'node:timers/promises';
import v8 from 'node:v8';
import vm from 'node:vm';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { madeId, paintedOf } from './lib/our-plays.mjs';

const SEEDS = Number(process.env.SEEDS ?? 5), FRAMES = Number(process.env.FRAMES ?? 6000), FIRST = Number(process.env.FIRST ?? 1);
const WINDOWS = [{ id: 'a', l: 120, t: 420, r: 620, b: 640, z: 3 }, { id: 'b', l: 640, t: 300, r: 1120, b: 560, z: 4 }];
const topsOf = windows => windows.map(({ id, l, r, t }) => ({ id: `${id}:top`, ownerId: id, kind: 'edge', x1: l, x2: r, y: t }));
const CASTS = [['bit', 'duck', 'bee'], ['dog', 'terminal', 'spark'], ['snowman', 'cactus', 'docker'], ['medusa', 'jack-o-lantern', 'ghost'], ['clawd', 'bit', 'spark']];
const LINES = Number(process.env.LINES ?? 12);             // of what happened before, with an error
const PER = 5;                                                // versions of the animations of each of the three, so every mark says whose it is

function chances(live, ids, seed) {
  const random = randomFrom(seedOf(`by chance ${seed}`)), yes = p => random() < p, one = list => list[Math.floor(random() * list.length)], { runtime, all } = live;
  const world = structuredClone(WINDOWS), log = [], breaks = [], held = new Set();
  let frame = 0, errors = 0, names = 0;
  const its = Object.fromEntries(ids.map((id, i) => {
    const versions = Array.from({ length: PER }, (_, v) => markedMoments(read(id), i * PER + v + 1));
    return [id, { versions, moments: Object.keys(versions[0]), files: new Map(), plays: {}, off: false, skins: [paintedOf(read(id), 50), paintedOf(read(id), 51, { color: '#335577' })], has: [], here: true, broken: new Set() }];
  }));
  // Whether this one of its animations can be seen: it's here, and picked if that is needed.
  const current = (id, as) => { const file = its[id].files.get(as); return file && (isSwitched(as) || its[id].plays[as] === file.play.id) ? file : null; };
  const playOf = (id, as) => `${id}.${its[id].versions[0][as].play.id}`;       // (a switch, and what Show me calls it)
  const give = id => runtime.setOwn(id, { animations: [...its[id].files.values()].map(({ file }) => file) });
  const put = (id, as, version, name) => { const file = its[id].versions[version][as]; its[id].files.set(as, { version: ids.indexOf(id) * PER + version + 1, play: file.play, file: name ? renamed(file, name) : file, nth: version, name }); };
  const mend = (id, as) => { for (const one of breaks) if (one.id === id && one.as === as) one.whole(); its[id].broken.delete(as); };
  const point = me => ({ x: me.x, y: me.y - 5 * me.s, pointerId: 1, pointerType: 'mouse' });
  const ways = {
    'a file comes or is changed': id => { const as = one(its[id].moments); mend(id, as); put(id, as, Math.floor(random() * PER)); give(id); return as; },
    'a file goes': id => { const as = one(its[id].moments); mend(id, as); its[id].files.delete(as); give(id); return as; },
    'another name': id => { const as = one(its[id].moments), file = its[id].files.get(as); if (!file) return null; mend(id, as); put(id, as, file.nth, `Name ${++names}`); give(id); return as; },
    'all go or come': id => { for (const as of its[id].moments) mend(id, as); if (its[id].files.size) its[id].files.clear(); else for (const as of its[id].moments) put(id, as, 0); give(id); return its[id].files.size; },
    'picks': id => { its[id].plays = Object.fromEntries(Object.entries(picksOf(its[id].versions[0])).filter(() => yes(0.75))); runtime.setCompanion(id, { plays: its[id].plays }); return Object.keys(its[id].plays).join(); },
    'a switch': id => { its[id].off = !its[id].off; runtime.setCompanion(id, { does: its[id].off ? { [playOf(id, one(['idle', 'dance']))]: false } : {} }); return its[id].off; },
    'skins come and go': id => { its[id].has = its[id].skins.filter(() => yes(0.6)); runtime.setOwn(id, { skins: its[id].has }); return its[id].has.length; },
    'wears': id => { const skin = one(['original', 'gold', ...its[id].skins.map(({ id }) => id)]); runtime.setCompanion(id, { skin }); return skin; },
    'size': id => { const size = one([-2, -1, 0, 0, 1, 2]); runtime.setCompanion(id, { size }); return size; },
    'everyone\'s size': () => { const size = one([3, 4, 4, 6]); runtime.setOptions({ size }); return size; },
    'picked up': id => { const me = all[id]; if (held.size || !live.cast.includes(me) || me.alpha < 1 || me.atHome) return null; if (!runtime.commands.hold(id, point(me))) return null; held.add(id); return id; },
    'carried': () => { const [id] = held; if (!id) return null; live.input({ type: 'move', pointerId: 1, pointerType: 'mouse', x: 60 + random() * (WIDE - 120), y: 80 + random() * 600, pressed: true }); return id; },
    'let go': () => { const [id] = held; if (!id) return null; held.clear(); live.input({ type: one(['up', 'up', 'cancel']), pointerId: 1, pointerType: 'mouse', x: all[id].x, y: all[id].y - 60 }); return id; },
    'clicked': id => { if (held.size) return null; const at = point(all[id]); live.input({ ...at, type: 'move', pressed: false }); live.input({ ...at, type: 'down' }); live.input({ ...at, type: 'up' }); return id; },
    'Show me': id => { if (held.has(id) || !its[id].here) return null; const key = one(runtime.showMe.list(id).filter(({ partner }) => !partner).map(({ key }) => key)); runtime.showMe.play(id, key).catch(error => { log.push(`Show me: ${error}`); errors = Infinity; }); return key; },
    'its own moment': id => { if (held.has(id) || !its[id].here) return null; const key = one(['nap', 'pests:bug', 'near', 'far', ...['idle', 'dance'].filter(as => its[id].files.has(as)).map(as => playOf(id, as))]); runtime.showMe.play(id, key).catch(error => { log.push(`Show me: ${error}`); errors = Infinity; }); return key; },
    'a duel': () => { const here = ids.filter(id => its[id].here && !held.has(id) && runtime.inspect.free(all[id])); if (here.length < 2) return null; runtime.commands.startDuel(all[here[0]], all[here[1]]); return here.join(); },
    'off or on the screen': id => { if (held.has(id)) return null; its[id].here = !its[id].here; runtime.setOnScreen(id, its[id].here); return its[id].here; },
    'a window moves': () => { const window = one(world), [dx, dy] = [random() * 120 - 60, random() * 100 - 50]; window.l += dx; window.r += dx; window.t += dy; window.b += dy; show(); return window.id; },
    'a window closes or opens': () => { const window = one(world); window.closed = !window.closed; if (!window.closed) Object.assign(window, WINDOWS.find(({ id }) => id === window.id)); show(); return `${window.id} ${!!window.closed}`; },
    'one throws': id => {
      const as = one(its[id].moments), play = all[id].design.plays?.find(play => play.as === as);
      if (!play || its[id].broken.has(as)) return null;
      const how = one(['asked', 'drawn']);
      its[id].broken.add(as); errors++; breaks.push({ id, as, whole: live.broken(id, play.id, how) });
      return `${as} ${how}`;
    },
    'set once more': id => { runtime.setCompanion(id, runtime.getCompanion(id)); give(id); return ''; },
  };
  // At the start each has all of them, picked.
  for (const id of ids) { for (const as of its[id].moments) put(id, as, 0); give(id); its[id].plays = picksOf(its[id].versions[0]); runtime.setCompanion(id, { plays: its[id].plays }); }
  const show = () => { const open = world.filter(({ closed }) => !closed); live.screen.occluders = open.map(({ closed, ...window }) => window); live.screen.surfaces = topsOf(open); };
  const names_ = Object.keys(ways), often = ['a file comes or is changed', 'a file goes', 'another name', 'picks', 'carried', 'let go', ...Array(12).fill('its own moment')];
  return { its, log, world, get errors() { return errors; },
    // (Somebody is at the computer, or all of them would only sleep.)
    next() { frame++; if (frame % 250 === 0 && !held.size) live.input({ type: 'move', x: random() * WIDE, y: random() * 200, pointerId: 1, pointerType: 'mouse', pressed: false }); if (!yes(0.05)) return; const way = one([...names_, ...often]), id = one(ids), what = ways[way](id); if (what !== null) log.push(`${frame} ${id}: ${way} (${what})`); },
    // What is wrong in this frame, or null. before: which rested before it.
    wrong(before) {
      const strange = live.errors.filter(error => !/^Error: broken when/.test(String(error)));
      if (strange.length) return `threw: ${strange.map(error => error?.stack ?? error)}`;
      if (live.errors.length > errors) return `${live.errors.length} errors told, only ${errors} broken`;
      if (live.failed().length) return `failed: ${JSON.stringify(live.failed())}`;
      for (const mark of live.seen()) {
        const [as, which] = mark.split(' '), version = Number(which.split('.')[0]), id = ids[Math.floor((version - 1) / PER)], file = current(id, as);
        if (!file || file.version !== version) return `${id} shows ${mark}, and has ${file ? `version ${file.version}` : 'none'}`;
        // (One that threw after it was drawn is off in the next frame.)
        if (live.rests(id)[file.play.id] && !(live.rests(id)[file.play.id] === 'wrong' && !before[id][file.play.id])) return `${id} shows ${mark}, which rests: ${live.rests(id)[file.play.id]}`;
        if (!its[id].here && !live.cast.includes(all[id])) return `${id} shows ${mark} and isn't on screen`;
      }
      for (const id of ids) {
        const me = all[id], rests = live.rests(id), plays = new Set((me.design.plays ?? []).map(play => play.id));
        if (its[id].here && !live.cast.includes(me)) return `${id} is lost`;
        if (![me.x, me.y, me.s, me.alpha, me.rot, me.jump].every(Number.isFinite)) return `${id} is nowhere: ${me.x} ${me.y}`;
        for (const [as, { play }] of its[id].files) {
          const counts = isSwitched(as) || its[id].plays[as] === play.id;
          if (counts && plays.has(play.id) === !!rests[play.id]) return `${id}: ${as} ${plays.has(play.id) ? 'plays' : 'doesn\'t play'}, and rests says ${JSON.stringify(rests)}`;
          if (!counts && plays.has(play.id)) return `${id}: ${as} plays and isn't picked`;
        }
        for (const which of plays) if (![...its[id].files.values()].some(({ play }) => play.id === which)) return `${id} plays ${which}, which isn't here`;
        if ((me.babies ?? []).some(({ c }) => c.design !== me.design)) return `${id}: a little one has another design`;
      }
      return null;
    },
    calm() { held.clear(); live.input({ type: 'cancel', pointerId: 1, pointerType: 'mouse', x: 0, y: 0 }); for (const { whole } of breaks) whole(); } };
}

for (let seed = FIRST; seed < FIRST + SEEDS; seed++) test(`anything happens by chance, ${seed}: nobody is lost, only what can play is seen, and at the end each is as before`, async () => {
  const ids = CASTS[seed % CASTS.length];
  await stand(ids, async live => {
    const { runtime, all, step } = live, bases = ids.map(id => runtime.baseOf(id)), chance = chances(live, ids, seed), unhandled = [], hear = error => unhandled.push(error), seen = new Set();
    process.on('unhandledRejection', hear);
    try {
      runtime.setOptions({ alive: true, activity: 'lively' });
      for (let i = 0; i < FRAMES; i++) {
        chance.next();
        const before = Object.fromEntries(ids.map(id => [id, live.rests(id)]));
        let wrong = chance.wrong(before);
        if (wrong && /shows/.test(wrong)) wrong = null;       // (the canvas has the frame before)
        await step();
        for (const mark of live.seen()) seen.add(mark.split('.')[0]);
        wrong ??= chance.wrong(before);
        assert.ok(!wrong && !unhandled.length, `frame ${i}: ${wrong ?? unhandled.map(error => error?.stack)}\n${chance.log.slice(-LINES).join('\n')}`);
      }
      // All of it is taken away, and they come to rest.
      chance.calm();
      runtime.setOptions({ alive: false, size: 4 });
      for (const id of ids) { runtime.setOwn(id, { skins: [], animations: [] }); runtime.setCompanion(id, { skin: 'original', size: 0, plays: {}, does: {} }); runtime.setOnScreen(id, true); }
      assert.ok(await live.until(() => ids.every(id => all[id].idle && !all[id].evil && all[id].alpha === 1), 9000), `they come to rest: ${ids.map(id => live.looksLike(all[id]))}`);
      await step(30);
      ids.forEach((id, i) => {
        const me = all[id], { shape } = me;
        assert.equal(me.design, bases[i], id);
        assert.ok(me.anchor && me.x > 0 && me.x < WIDE && me.y > 0 && me.y < HIGH && !me.sleeping && !me.held && me.s === 4, `${id}: ${live.looksLike(me)}`);
        if (me.anchor.rest === 'stand') assert.deepEqual([{ ...shape }, me.view], [{ ...me.shapes.normal }, 'front'], id);
      });
      assert.deepEqual([live.seen(), live.failed()], [[], []]);
      assert.ok(seen.size > 2, `it was worth it: ${[...seen]}`);
    } finally { process.off('unhandledRejection', hear); }
  }, { throws: true, surfaces: topsOf(WINDOWS), occluders: WINDOWS });
});

// ---------- not forever ----------
test('a thousand changes leave nothing behind: old designs are forgotten, nothing is left on the screen, and the memory doesn\'t grow', async () => {
  v8.setFlagsFromString('--expose-gc');
  const collect = vm.runInNewContext('gc'), swept = async () => { for (let i = 0; i < 4; i++) { await breathe(); collect(); } return process.memoryUsage().heapUsed; };
  await stand(['bit', 'medusa'], async live => {
    const { runtime, all, step } = live, ids = ['bit', 'medusa'], versions = ids.map(id => [1, 2, 3, 4].map(version => markedMoments(read(id), version))), old = [], sizes = [];
    // (Each file is a new object with another name, as they come from a host that reads them anew.)
    const change = async n => {
      for (const [i, id] of ids.entries()) {
        const files = Object.values(structuredClone(versions[i][n % 4])).filter((_, k) => (n + k) % 5);
        for (const file of files) file.play.name = `Change ${n}`;
        runtime.setOwn(id, { animations: files, skins: n % 3 ? [paintedOf(read(id), 60 + n % 3, { name: `Change ${n}` })] : [] });
        runtime.setCompanion(id, { plays: n % 7 ? picksOf(versions[i][0]) : {}, skin: n % 2 ? madeId(61) : 'original', does: n % 5 ? {} : { [`${id}.${madeId(4)}`]: false } });
        old.push(new WeakRef(all[id].design), ...(all[id].design.plays ?? []).map(play => new WeakRef(play)));
        if (n % 40 === 0) { const as = ['walk', 'sleep', 'attack', 'idle', 'dance'][(n / 40) % 5]; live.begin(id, as, { name: versions[i][0][as].play.id }); };
      }
      await step(2);
    };
    const count = () => ({ things: runtime.inspect.props.size, cast: live.cast.length, known: Object.keys(all).length });
    for (let n = 0; n < 1000; n++) { await change(n); if (n === 199 || n === 599 || n === 999) sizes.push(await swept()); }
    for (const id of ids) { runtime.setOwn(id, { animations: [], skins: [] }); runtime.setCompanion(id, { plays: {}, does: {}, skin: 'original' }); }
    assert.ok(await live.until(() => ids.every(id => all[id].idle), 3000));
    await step(60);
    await swept();
    const alive = old.filter(ref => ref.deref()).length;
    assert.ok(alive < 60, `${alive} of ${old.length} old designs and animations are still kept`);
    assert.deepEqual([count(), live.seen(), live.errors], [{ things: 0, cast: 2, known: 2 }, [], []]);
    const [first, middle, last] = sizes.map(size => size / 1e6);
    // (Its own list of changes grows here, too.)
    assert.ok(last - first < 12, `${first.toFixed(1)}, ${middle.toFixed(1)} and ${last.toFixed(1)} MB after 200, 600 and 1000 changes`);
  });
});
