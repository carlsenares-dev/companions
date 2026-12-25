// A host that brings the fights only when there's something to fight (runtime/fights.js; the website does): when they're
// asked for, what goes on until they're here, and what happens when they never come.
// Run: node --test tools/fights-later.test.mjs
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startLive, design } from './live-runtime.mjs';

const { createFights } = await import('../runtime/fights.js');
const { duelOn } = await import('../engine/duel.js');
const { useClock } = await import('../engine/clock.js');
const theFights = await import('../engine/fights.js');

const TEN_MINUTES = 10 * 60000;
const warn = console.warn;
let live = null, warnings = [];
console.warn = (...words) => { warnings.push(words.join(' ')); };
afterEach(async () => { await live?.stop(); live = null; warnings = []; assert.equal(duelOn(), null); });
process.on('exit', () => { console.warn = warn; });

// A host's way to bring them: counts how often it's asked, and answers when it's told to.
function sender() {
  const asked = [], from = () => new Promise((resolve, reject) => { asked.push({ resolve, reject }); });
  return { from, asked, arrive: () => asked.at(-1).resolve(theFights), fail: () => asked.at(-1).reject(new Error('404')) };
}
const start = async (ids, fights, more = {}) => {
  live = await startLive({ designs: Object.fromEntries(ids.map(id => [id, design(id)])), ...(fights && { fights }), ...more, options: { companions: ids, ...more.options } });
  return live;
};
// From now on a duel (or an evil spell) is due all the time, as it else is after half an hour (or two).
const due = (...clocks) => { for (const name of clocks) live.runtime.inspect.clocks[name + 'Due'] = 0; };
// What a Show me answered, or 'none' when it hasn't after a moment (it plays, say).
async function answer(shown) {
  let said = 'none';
  shown.then(a => { said = a; });
  await live.until(() => said !== 'none', 60);
  return said;
}
// Picks it up as soon as it shows; the answer lets it go again.
async function pickUp(id) {
  let regions = [], at = null;
  const off = live.runtime.on('hitRegions', list => { regions = list; });
  const press = () => regions.find(r => r.id === id)?.parts.map(p => ({ x: p.x + p.width / 2, y: p.y + p.height / 2 }))
    .find(p => live.input({ type: 'down', pointerId: 1, ...p }) === id);
  assert.ok(await live.until(() => (at ??= press())));
  off();
  const there = { pointerId: 1, x: at.x + 20, y: at.y - 60 };
  live.input({ type: 'move', ...there });
  assert.ok(await live.until(() => live.all[id].held));
  return () => live.input({ type: 'up', ...there });
}
const evil = { saved: { 'companion.duck': JSON.stringify({ does: { 'fight.evil': true, 'fight.duel': false } }) } };
const peaceful = id => ({ [`companion.${id}`]: JSON.stringify({ does: { 'fight.duel': false } }) });

// ---------- when they're asked for ----------
test('one companion never asks for them, nor do two of which only one fights, nor two before a duel is due', async () => {
  const host = sender();
  await start(['duck'], host.from);
  due('fight', 'evil'); await live.step(200);
  await live.stop();
  await start(['duck', 'bit'], host.from, { saved: peaceful('bit') });
  due('fight', 'evil'); await live.step(200);
  await live.stop();
  await start(['duck', 'bit'], host.from);
  await live.step(200);
  assert.equal(host.asked.length, 0);
  due('fight');
  assert.ok(await live.until(() => host.asked.length), 'and then they do');
});

test('a duel that is due waits until they are here, and the companions don\'t wait with it', async () => {
  const host = sender();
  await start(['duck', 'bit'], host.from);
  due('fight');
  assert.ok(await live.until(() => host.asked.length));
  let frames = 0;
  live.runtime.on('frame', () => { frames++; });
  const shown = live.runtime.showMe.play('duck', 'think');
  await live.step(400);
  assert.equal(frames, 400);
  assert.deepEqual(await shown, { played: true, reason: null }, 'one does something else meanwhile');
  assert.equal(host.asked.length, 1, 'asked once, however long it takes');
  assert.equal(duelOn(), null);
  host.arrive();
  assert.ok(await live.until(() => duelOn()));
  assert.deepEqual(duelOn().fighters.map(me => me.design.id).sort(), ['bit', 'duck']);
  assert.ok(await live.until(() => !duelOn(), 3000), 'and it comes to its end');
  live.runtime.inspect.clocks.fight = 1;                       // (due again)
  live.runtime.inspect.clocks.fightDue = 0;
  assert.ok(await live.until(() => duelOn()), 'then the next');
  assert.equal(host.asked.length, 1);
  assert.deepEqual([live.errors, live.failed(), warnings], [[], [], []]);
});

test('an evil spell that is due waits until they are here, and then plays out', async () => {
  const host = sender();
  await start(['duck', 'bit'], host.from, evil);
  due('evil');
  assert.ok(await live.until(() => host.asked.length));
  await live.step(100);
  assert.ok(live.cast.every(me => !me.evil));
  host.arrive();
  assert.ok(await live.until(() => live.all.duck.evil));
  live.runtime.inspect.clocks.evilDue = Infinity;
  assert.ok(await live.until(() => live.all.duck.evil?.target === live.all.bit), 'it goes after the other one');
  live.all.duck.evil.until = 0;
  assert.ok(await live.until(() => !live.all.duck.evil, 3000), 'and is itself again when its time is up');
  assert.deepEqual([host.asked.length, live.errors, live.failed()], [1, [], []]);
});

// ---------- when they can't be had ----------
test('without them there are no duels and no errors, and the host is asked again only now and then', async () => {
  const host = sender();
  await start(['duck', 'bit'], host.from);
  due('fight');
  assert.ok(await live.until(() => host.asked.length));
  host.fail();
  await live.step(300);
  assert.equal(host.asked.length, 1);
  assert.equal(duelOn(), null);
  assert.deepEqual([live.errors, live.failed(), live.cast.length], [[], [], 2]);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /no fights for now.*404/);
});

test('how often they are asked for: once while they come, again ten minutes after a failure, never once they\'re here', async t => {
  let now = 0;
  useClock({ now: () => now });
  t.after(() => useClock(null));
  const host = sender(), fights = createFights(host.from), settle = () => new Promise(resolve => setImmediate(resolve));
  assert.deepEqual([fights.ready(), fights.ready(), fights.code, host.asked.length], [false, false, null, 1]);
  host.fail(); await settle();
  now += TEN_MINUTES - 1;
  assert.deepEqual([fights.ready(), host.asked.length], [false, 1]);
  now += 1;
  assert.deepEqual([fights.ready(), host.asked.length], [false, 2]);
  host.asked[1].resolve(null); await settle();
  assert.deepEqual([fights.ready(), host.asked.length], [false, 2], 'nothing came: that is a failure too');
  assert.equal(warnings.length, 1, 'said once');
  const [one, other] = [fights.bring(), fights.bring()];       // (somebody wants to see a fight: at once)
  assert.equal(host.asked.length, 3);
  host.arrive();
  assert.deepEqual([await one, await other, fights.ready(), await fights.bring(), host.asked.length], [true, true, true, true, 3]);
  assert.equal(fights.code, theFights);
});

test('a host that can\'t even ask is one that hasn\'t got them', async () => {
  const fights = createFights(() => { throw new Error('no address'); });
  assert.equal(await fights.bring(), false);
  assert.equal(fights.ready(), false);
});

// ---------- Show me and commands ----------
test('a Show me of a duel waits for them while the two go about their day', async () => {
  const host = sender();
  await start(['duck', 'bit'], host.from);
  const events = [];
  live.runtime.on('showMe', e => events.push(e.playing));
  const shown = live.runtime.showMe.play('duck', 'fight.duel', { with: 'bit' });
  await live.step(60);
  assert.deepEqual([host.asked.length, events, live.cast.some(me => live.runtime.inspect.free(me))], [1, [], true]);
  host.arrive();
  assert.ok(await live.until(() => duelOn()?.fighters.includes(live.all.duck)));
  assert.ok(await live.until(() => !duelOn(), 3000) && await live.until(() => events.length === 2, 3000));
  assert.deepEqual(await shown, { played: true, reason: null });
  assert.deepEqual([live.errors, live.failed()], [[], []]);
});

test('a Show me of a fight that can\'t be had says so, brings nobody, and can be asked for again', async () => {
  const host = sender();
  await start(['duck', 'bit'], host.from, { options: { companions: ['duck'] } });
  for (const key of ['fight.duel', 'fight.evil']) {
    const shown = live.runtime.showMe.play('duck', key), asked = host.asked.length;
    await live.step(5);
    assert.equal(host.asked.length, asked + 1, key);
    host.fail();
    assert.deepEqual(await shown, { played: false, reason: 'failed' }, key);
    assert.deepEqual(live.cast.map(me => me.design.id), ['duck'], key);
  }
  const shown = live.runtime.showMe.play('duck', 'fight.evil');
  await live.step(5);
  host.arrive();
  assert.ok(await live.until(() => live.all.duck.evil));
  live.all.duck.evil.until = 0;
  assert.ok(await live.until(() => !live.all.duck.evil && live.all.duck.idle));
  await live.step(5);
  assert.deepEqual(await shown, { played: true, reason: null });
  assert.deepEqual([live.errors, live.failed()], [[], []]);
});

test('what was asked for later isn\'t taken over by a duel that had to wait', async () => {
  const host = sender();
  await start(['duck', 'bit'], host.from);
  const duel = live.runtime.showMe.play('duck', 'fight.duel', { with: 'bit' });
  await live.step(5);
  const nap = live.runtime.showMe.play('duck', 'nap');
  await live.step(20);
  host.arrive();
  assert.deepEqual(await answer(duel), { played: false, reason: 'replaced' });
  assert.ok(await live.until(() => live.all.duck.sleeping), 'it naps on');
  // The same one twice while they come: the later one counts.
  await live.stop();
  const again = sender();
  await start(['duck', 'bit'], again.from);
  const first = live.runtime.showMe.play('duck', 'fight.duel', { with: 'bit' }), second = live.runtime.showMe.play('duck', 'fight.duel', { with: 'bit' });
  await live.step(5);
  again.arrive();
  assert.ok(await live.until(() => duelOn()));
  assert.ok(await live.until(() => !duelOn(), 3000));
  await live.until(() => live.all.duck.idle && live.all.bit.idle);
  await live.step(5);
  assert.deepEqual([(await first).reason, (await second).played, again.asked.length], ['replaced', true, 1]);
  assert.ok(nap);
});

test('nor is what was asked of its partner alone', async () => {
  const host = sender();
  await start(['duck', 'bit'], host.from);
  const duel = live.runtime.showMe.play('duck', 'fight.duel', { with: 'bit' });
  await live.step(5);
  live.runtime.showMe.play('bit', 'nap');
  await live.step(20);
  host.arrive();
  assert.deepEqual(await answer(duel), { played: false, reason: 'replaced' });
  assert.ok(await live.until(() => live.all.bit.sleeping), 'it naps on');
  assert.deepEqual([duelOn(), live.errors], [null, []]);
});

for (const [who, id] of [['the one it is of', 'duck'], ['its partner', 'bit']]) {
  test(`while a duel somebody wants to see loads, ${who} is picked up and stays in the hand`, async () => {
    const host = sender();
    await start(['duck', 'bit'], host.from);
    const duel = live.runtime.showMe.play('duck', 'fight.duel', { with: 'bit' }), me = live.all[id];
    const letGo = await pickUp(id);
    assert.equal(host.asked.length, 1);
    host.arrive();
    assert.deepEqual(await answer(duel), { played: false, reason: 'replaced' });
    await live.step(30);
    assert.deepEqual([me.held, duelOn(), live.errors], [true, null, []]);
    letGo();
    assert.ok(await live.until(() => !me.held && me.idle), 'let go, it lands');
    live.runtime.showMe.play('duck', 'fight.duel', { with: 'bit' });
    assert.ok(await live.until(() => duelOn()), 'and the next one plays');
  });

  test(`while a duel somebody wants to see loads, ${who} is taken off and stays off`, async () => {
    const host = sender();
    await start(['duck', 'bit'], host.from);
    const duel = live.runtime.showMe.play('duck', 'fight.duel', { with: 'bit' });
    await live.step(5);
    live.runtime.setOnScreen(id, false);
    host.arrive();
    assert.deepEqual(await answer(duel), { played: false, reason: 'replaced' });
    await live.step(30);
    assert.deepEqual([live.cast.some(me => me.design.id === id), live.cast.length, duelOn(), live.errors], [false, 1, null, []]);
    live.runtime.showMe.play('duck', 'fight.duel', { with: 'bit' });
    assert.ok(await live.until(() => duelOn()), 'asked for with it off the screen, it comes for the duel');
  });
}

test('one that was only visiting and leaves while they load comes back for the duel', async () => {
  const host = sender();
  await start(['duck', 'bit'], host.from, { options: { companions: ['duck'] } });
  const visit = live.runtime.showMe.play('bit', 'think');
  assert.ok(await live.until(() => live.cast.includes(live.all.bit)));
  const duel = live.runtime.showMe.play('duck', 'fight.duel', { with: 'bit' });
  assert.ok(await live.until(() => !live.cast.includes(live.all.bit), 3000));
  assert.equal((await visit).played, true);
  host.arrive();
  assert.ok(await live.until(() => duelOn()?.fighters.includes(live.all.bit)));
  assert.ok(duel);
});

test('one already in the hand when a Show me is asked for plays it', async () => {
  await start(['duck']);
  await pickUp('duck');
  const shown = live.runtime.showMe.play('duck', 'think');
  assert.ok(await live.until(() => live.runtime.inspect.all.duck.idle === false && !live.all.duck.held));
  await live.until(() => live.all.duck.idle);
  await live.step(5);
  assert.deepEqual(await shown, { played: true, reason: null });
});

test('a host\'s command for an evil spell begins once they are here', async () => {
  const host = sender();
  await start(['duck', 'bit'], host.from);
  live.runtime.commands.turnEvil(live.all.duck);
  await live.step(20);
  assert.deepEqual([host.asked.length, live.cast.length, live.all.duck.evil, live.errors], [1, 2, null, []]);
  host.arrive();
  assert.ok(await live.until(() => live.all.duck.evil));
  assert.deepEqual([live.errors, live.failed()], [[], []]);
});

test('a host\'s command for a duel begins once they are here, if both are still on screen', async () => {
  const host = sender();
  await start(['duck', 'bit'], host.from);
  const { commands } = live.runtime, { duck, bit } = live.all;
  commands.startDuel(duck, bit);
  await live.step(20);
  assert.deepEqual([host.asked.length, duelOn()], [1, null]);
  live.runtime.setOnScreen('bit', false);
  host.arrive();
  await live.step(30);
  assert.deepEqual([duelOn(), live.cast, live.errors], [null, [duck], []]);
  live.runtime.setOnScreen('bit', true);
  commands.startDuel(duck, bit);
  assert.ok(!duck.idle && !bit.idle, 'here, it begins at once');
  assert.ok(await live.until(() => duelOn()));
});

// ---------- a runtime that goes while they come ----------
test('a runtime destroyed while they come leaves nothing behind, and the next one has its duel', async () => {
  const host = sender();
  await start(['duck', 'bit'], host.from);
  due('fight');
  assert.ok(await live.until(() => host.asked.length));
  const shown = live.runtime.showMe.play('duck', 'fight.evil');
  live.runtime.commands.startDuel(live.all.duck, live.all.bit);
  await live.step(5);
  const { errors } = live;
  await live.stop();
  host.arrive();
  assert.deepEqual(await shown, { played: false, reason: 'paused' });
  assert.deepEqual([duelOn(), errors, warnings], [null, [], []]);
  await start(['duck', 'bit'], host.from);
  due('fight');
  assert.ok(await live.until(() => host.asked.length === 2));
  host.arrive();
  assert.ok(await live.until(() => duelOn()));
  assert.deepEqual([live.errors, live.failed()], [[], []]);
});

// ---------- hosts that have them from the start ----------
test('without a way to bring them they are here from the start, and nothing waits', async () => {
  await start(['duck', 'bit']);
  const { commands } = live.runtime, { duck, bit } = live.all;
  await live.until(() => duck.idle && bit.idle);
  commands.startDuel(duck, bit);
  assert.ok(!duck.idle && !bit.idle, 'it begins in the same call');
  assert.ok(await live.until(() => duelOn()));
});

test('one that turned evil is itself again when Cupid shoots it', async () => {
  await start(['cupid', 'duck']);
  const { cupid, duck } = live.all;
  live.runtime.commands.turnEvil(duck);
  assert.ok(await live.until(() => duck.evil));
  duck.evil.until = Infinity;
  const shown = live.runtime.showMe.play('cupid', 'lovematch');
  assert.ok(await live.until(() => !duck.evil, 3000));
  assert.ok(await live.until(() => cupid.idle, 3000));
  await live.step(5);
  assert.equal((await shown).played, true);
  assert.deepEqual([live.errors, live.failed()], [[], []]);
});

// ---------- the website's build ----------
test('the website has one copy of the fights, in a file no companion brings, and everyone sees its duel', async t => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), folder = await mkdtemp(path.join(tmpdir(), 'web-build-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  execFileSync(process.execPath, ['web/build.mjs', '--out', path.join(folder, 'c.js')], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
  const parts = path.join(folder, 'companions'), files = (await readdir(parts)).filter(name => name.endsWith('.js'));
  const script = await readFile(path.join(folder, 'c.js'), 'utf8'), text = new Map();
  for (const name of files) text.set(name, await readFile(path.join(parts, name), 'utf8'));
  // Which files hold a module of the repository: their source maps say.
  const holding = async module => {
    const found = [];
    for (const file of ['c.js', ...files.map(name => 'companions/' + name)]) {
      if (JSON.parse(await readFile(path.join(folder, file + '.map'), 'utf8')).sources.some(source => source.endsWith('/' + module))) found.push(file);
    }
    return found;
  };
  const fightsFile = files.find(name => /^fights-[A-Z0-9]{8}\.js$/.test(name));
  assert.deepEqual(await holding('engine/fights.js'), ['companions/' + fightsFile]);
  assert.deepEqual(await holding('engine/duel.js'), ['c.js'], 'and who duels is known to the script alone');
  assert.ok(script.includes('fights,' + fightsFile.slice(-11, -3)), 'the script knows its name');
  assert.deepEqual(files.filter(name => name !== fightsFile && text.get(name).includes(fightsFile)), [], 'nobody else brings it');
  // Its duel, in a runtime that has everything else from the start: the files take the engine from the script, here the real one.
  const modules = globalThis[Symbol.for('companions.modules')] = {};
  t.after(() => { delete globalThis[Symbol.for('companions.modules')]; });
  for (const code of text.values()) for (const m of code.matchAll(/\?\.\["((?:engine|runtime)\/[\w/-]+\.js)"\]/g)) modules[m[1]] ??= await import(`../${m[1]}`);
  let brought = null;
  await start(['duck', 'bit'], async () => (brought = await import(pathToFileURL(path.join(parts, fightsFile)))));
  live.runtime.commands.startDuel(live.all.duck, live.all.bit);
  assert.ok(await live.until(() => duelOn()?.fighters.includes(live.all.duck)));
  assert.notEqual(brought.duel, theFights.duel, '(the build\'s own, not the repository\'s)');
  assert.equal(brought.duelOn(), duelOn());
  assert.deepEqual([live.errors, live.failed()], [[], []]);
});
