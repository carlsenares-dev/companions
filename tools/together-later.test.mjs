// A host that brings what companions play together only once it's due (parties, dancing and file basketball: runtime/together.js;
// the website does): when it's asked for, what goes on until it's here, and what happens when it never comes.
// Run: node --test tools/together-later.test.mjs
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { startLive, design } from './live-runtime.mjs';
import { answer as answerIn, pickUp as pickUpIn, sender as bringing, website } from './lib/comes-later.mjs';
import { buildWith } from './lib/build-with.mjs';
import { leaningOf } from './lib/our-plays.mjs';

const { createTogether } = await import('../runtime/together.js');
const { partyOn } = await import('../engine/party.js');
const { duelOn } = await import('../engine/duel.js');
const { hooks } = await import('../engine/hooks.js');
const { clockNow, useClock } = await import('../engine/clock.js');
const theGames = await import('../engine/together.js');

const TEN_MINUTES = 10 * 60000;
const warn = console.warn;
let live = null, warnings = [];
console.warn = (...words) => { warnings.push(words.join(' ')); };
afterEach(async () => { await live?.stop(); live = null; warnings = []; assert.equal(partyOn(), null); });
process.on('exit', () => { console.warn = warn; });

const sender = () => bringing(theGames), answer = shown => answerIn(live, shown), pickUp = id => pickUpIn(live, id);
// Clawd throws parties and files, Foldi catches them, Termi throws files; the duck and Bit only dance along.
const start = async (ids, together, { options, ...more } = {}) => {
  live = await startLive({ designs: Object.fromEntries(ids.map(id => [id, design(id)])), ...(together && { together }), ...more, options: { companions: ids, ...options } });
  Object.assign(clocks(), { fightDue: Infinity, evilDue: Infinity });
  return live;
};
const clocks = () => live.runtime.inspect.clocks;
// From now on something they play together is due all the time, as it else is after a few minutes. `after`: what there was last.
const due = (after = null) => Object.assign(clocks(), { played: after, play: 0, playDue: 0 });
const file = () => [...live.runtime.inspect.props].find(prop => prop.kind === 'file');
const all = kind => [...live.runtime.inspect.props].filter(prop => prop.kind === kind).length;
// Nobody is in a party or a game, or on the way to one, and nothing of one is there.
const nothingBegan = () => assert.deepEqual([partyOn(), hooks.beat(clockNow()), file(), all('speaker'), live.cast.filter(me => me.hosting || me.dancing).length], [null, null, undefined, 0, 0]);
const fine = () => assert.deepEqual([live.errors, live.failed()], [[], []]);

// ---------- when it's asked for ----------
test('one companion never asks for it, whatever it could throw, and the time doesn\'t count for it', async () => {
  const host = sender();
  await start(['clawd'], host.from);
  due(); await live.step(300);
  assert.deepEqual([host.asked.length, clocks().play], [0, 0]);
  nothingBegan();
});

test('nor do two before something is due, nor two that play nothing, nor when the turn is a party\'s and nobody throws them', async () => {
  const host = sender();
  await start(['duck', 'bit'], host.from);
  due(); await live.step(200);
  await live.stop();
  await start(['terminal', 'explorer'], host.from);
  await live.step(200);
  assert.ok(clocks().play > 5000, 'the time counts for these two');
  due('ball');
  assert.ok(await live.until(() => clocks().playDue > 0), 'the turn passes');
  assert.deepEqual([clocks().played, host.asked.length], ['party', 0]);
  due('party');
  assert.ok(await live.until(() => host.asked.length), 'and then it is theirs');
});

test('a party that is due waits until it is here, and nobody waits with it', async () => {
  const host = sender();
  await start(['clawd', 'duck', 'bit'], host.from);
  due();
  assert.ok(await live.until(() => host.asked.length));
  let frames = 0, still = 0;
  live.runtime.on('frame', () => { frames++; if (live.cast.every(me => me.idle)) still++; });
  const shown = live.runtime.showMe.play('duck', 'think');
  await live.step(600);
  nothingBegan();
  assert.equal(frames, 600);
  assert.ok(still < 580, `they go on with their lives (${still} of 600 frames nobody did anything)`);
  assert.deepEqual(await shown, { played: true, reason: null }, 'one does something else meanwhile');
  assert.equal(host.asked.length, 1, 'asked once, however long it takes');
  assert.deepEqual([clocks().played, clocks().playDue], [null, 0], 'and the turn is still to come');
  host.arrive();
  assert.ok(await live.until(() => partyOn(), 1500));
  assert.equal(partyOn().host, live.all.clawd);
  assert.ok(await live.until(() => live.all.duck.dancing || live.all.bit.dancing || live.cast.filter(me => me !== live.all.clawd && !me.idle).length === 2), 'the others join in');
  assert.equal(typeof hooks.beat(clockNow()).n, 'number', 'and whoever bounces hears the beat');
  clocks().playDue = Infinity;
  assert.ok(await live.until(() => !partyOn(), 3000), 'it comes to its end');
  assert.equal(host.asked.length, 1);
  fine(); assert.deepEqual(warnings, []);
});

test('so does a game, and the one after it asks for nothing', async () => {
  const host = sender();
  await start(['terminal', 'explorer'], host.from);
  due();
  assert.ok(await live.until(() => host.asked.length));
  await live.step(100);
  nothingBegan();
  host.arrive();
  assert.ok(await live.until(() => file()));
  clocks().playDue = Infinity;
  assert.ok(await live.until(() => live.cast.every(me => me.idle) && !file(), 3000));
  due('party');
  assert.ok(await live.until(() => file()));
  assert.equal(host.asked.length, 1);
  fine();
});

test('who is free by then begins: not one that was picked up, or taken off, while it loaded', async () => {
  const host = sender();
  await start(['clawd', 'terminal', 'explorer'], host.from);
  due('ball');
  assert.ok(await live.until(() => host.asked.length));
  const letGo = await pickUp('clawd');
  host.arrive();
  await live.step(100);
  assert.equal(live.all.clawd.held, true);
  nothingBegan();
  letGo();
  assert.ok(await live.until(() => partyOn(), 1500), 'let go, it throws the party');
  await live.stop();
  const other = sender();
  await start(['clawd', 'terminal', 'explorer'], other.from);
  due('party');
  assert.ok(await live.until(() => other.asked.length));
  live.runtime.setOnScreen('clawd', false);
  other.arrive();
  assert.ok(await live.until(() => file()));
  assert.deepEqual([file().owner, live.cast.length], [live.all.terminal, 2]);
  fine();
});

// ---------- when it can't be had ----------
test('without it there are no parties, no games and no errors, everything else goes on, and the host is asked again only now and then', async () => {
  const host = sender();
  await start(['clawd', 'explorer', 'duck'], host.from);
  due();
  assert.ok(await live.until(() => host.asked.length));
  host.fail();
  await live.step(300);
  assert.equal(host.asked.length, 1);
  nothingBegan();
  clocks().fightDue = 0;
  assert.ok(await live.until(() => duelOn()), 'a duel is had all the same');
  fine();
  assert.equal(live.cast.length, 3);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /no parties and no games for now.*404/);
});

test('how often it is asked for: once while it comes, again ten minutes after a failure, never once it\'s here', async t => {
  let now = 0;
  useClock({ now: () => now });
  t.after(() => useClock(null));
  const host = sender(), together = createTogether(host.from), settle = () => new Promise(resolve => setImmediate(resolve));
  assert.deepEqual([together.ready(), together.ready(), together.code, host.asked.length], [false, false, null, 1]);
  host.fail(); await settle();
  now += TEN_MINUTES - 1;
  assert.deepEqual([together.ready(), host.asked.length], [false, 1]);
  now += 1;
  assert.deepEqual([together.ready(), host.asked.length], [false, 2]);
  host.arrive(); await settle();
  assert.deepEqual([together.ready(), await together.bring(), together.code, host.asked.length, warnings.length], [true, true, theGames, 2, 1]);
});

// ---------- Show me ----------
const MOMENTS = [['clawd', 'party.host'], ['duck', 'party.join'], ['terminal', 'basketball.throw'], ['duck', 'dance.step']];
for (const [id, key] of MOMENTS) {
  test(`a Show me (${key}) waits for it while everybody goes about their day, and says so when it can't be had`, async () => {
    const host = sender();
    await start(['clawd', 'duck', 'terminal', 'explorer'], host.from);
    const events = [], refused = live.runtime.showMe.play(id, key);
    live.runtime.on('showMe', e => events.push(e.playing));
    await live.step(60);
    assert.deepEqual([host.asked.length, events, live.cast.some(me => live.runtime.inspect.free(me))], [1, [], true]);
    nothingBegan();
    host.fail();
    assert.deepEqual(await refused, { played: false, reason: 'failed' });
    assert.deepEqual([events, live.cast.length], [[], 4]);
    const shown = live.runtime.showMe.play(id, key);
    await live.step(5);
    assert.equal(host.asked.length, 2, 'the next one asks again, at once');
    host.arrive();
    assert.ok(await live.until(() => events.length === 2, 4000));
    assert.deepEqual([await shown, warnings.length], [{ played: true, reason: null }, 1]);
    fine();
  });
}

test('so does a Show me of a dance somebody made, and nothing else they can do waits for it', async () => {
  const host = sender();
  await start(['bit'], host.from, { options: { alive: false } });
  const dance = leaningOf(design('bit'), 'dance', { view: 'front', n: 1 });
  live.runtime.setOwn('bit', { animations: [dance] });
  await live.step(5);
  assert.deepEqual(await answer(live.runtime.showMe.play('bit', 'poppixel')), 'none');
  await live.until(() => live.all.bit.idle);
  assert.equal(host.asked.length, 0);
  const shown = live.runtime.showMe.play('bit', `bit.${dance.play.id}`);
  await live.step(5);
  assert.equal(host.asked.length, 1);
  host.arrive();
  assert.ok(await live.until(() => live.all.bit.pose.variant?.startsWith(dance.play.id)));
  let over = null;
  shown.then(a => { over = a; });
  assert.ok(await live.until(() => over, 3000));
  assert.equal(over.played, true);
  fine();
});

test('what was asked for later isn\'t taken over by a party or a game that had to wait', async () => {
  for (const [id, key, other] of [['clawd', 'party.host', 'clawd'], ['duck', 'party.join', 'clawd'], ['clawd', 'basketball.throw', 'explorer']]) {
    const host = sender();
    await start(['clawd', 'duck', 'explorer'], host.from);
    const shown = live.runtime.showMe.play(id, key);
    await live.step(5);
    live.runtime.showMe.play(other, 'nap');
    await live.step(20);
    host.arrive();
    assert.deepEqual(await answer(shown), { played: false, reason: 'replaced' }, key);
    assert.ok(await live.until(() => live.all[other].sleeping), 'it naps on');
    nothingBegan();
    fine();
    await live.stop();
  }
});

for (const [who, id] of [['the one it is of', 'clawd'], ['its partner', 'explorer']]) {
  test(`while a game somebody wants to see loads, ${who} is picked up and stays in the hand, or is taken off and stays off`, async () => {
    for (const how of ['picked up', 'taken off']) {
      const host = sender();
      await start(['clawd', 'explorer'], host.from);
      const shown = live.runtime.showMe.play('clawd', 'basketball.throw', { with: 'explorer' });
      await live.step(5);
      if (how === 'picked up') await pickUp(id); else live.runtime.setOnScreen(id, false);
      host.arrive();
      assert.deepEqual(await answer(shown), { played: false, reason: 'replaced' }, how);
      await live.step(30);
      assert.deepEqual([live.all[id].held, live.cast.includes(live.all[id])], how === 'picked up' ? [true, true] : [false, false]);
      nothingBegan();
      fine();
      await live.stop();
    }
  });
}

// ---------- commands ----------
test('a host\'s command for a party begins once it is here', async () => {
  const host = sender();
  await start(['clawd', 'duck'], host.from);
  live.runtime.commands.startParty(live.all.clawd);
  await live.step(100);
  assert.equal(host.asked.length, 1);
  nothingBegan();
  host.arrive();
  assert.ok(await live.until(() => partyOn(), 1500));
  assert.deepEqual([partyOn().host, host.asked.length], [live.all.clawd, 1]);
  fine();
});

test('but not with one that was picked up, taken off, fell asleep or was asked for something else meanwhile', async () => {
  const after = {
    'picked up': () => pickUp('clawd'),
    'taken off': async () => { live.runtime.setOnScreen('clawd', false); await live.step(60); },
    asleep: async () => { live.input({ type: 'idle', ms: 60 * 60000 }); assert.ok(await live.until(() => live.all.clawd.sleeping, 4000)); },
    asked: async () => { live.runtime.showMe.play('clawd', 'nap'); assert.ok(await live.until(() => live.all.clawd.sleeping)); },
  };
  for (const [what, happens] of Object.entries(after)) {
    const host = sender();
    await start(['clawd', 'duck'], host.from);
    live.runtime.commands.startParty(live.all.clawd);
    await live.step(5);
    await happens();
    const { held, sleeping } = live.all.clawd;
    host.arrive();
    await live.step(60);
    nothingBegan();
    assert.deepEqual([live.all.clawd.held, live.all.clawd.sleeping], [held, sleeping], what);
    fine();
    await live.stop();
  }
});

// ---------- a runtime that goes while it comes ----------
test('a runtime destroyed while it comes leaves nothing behind, and the next one has its party', async () => {
  const host = sender();
  await start(['clawd', 'duck'], host.from);
  due();
  assert.ok(await live.until(() => host.asked.length));
  const shown = live.runtime.showMe.play('duck', 'dance.step'), its = live.runtime.commands.bringTogether(), { clawd } = live.all;
  live.runtime.commands.startParty(clawd);
  await live.step(5);
  const { errors } = live;
  await live.stop();
  host.arrive();
  assert.deepEqual([await shown, await its], [{ played: false, reason: 'paused' }, theGames]);
  assert.deepEqual([partyOn(), !!clawd.hosting, errors, warnings], [null, false, [], []]);
  await start(['clawd', 'duck'], host.from);
  due();
  assert.ok(await live.until(() => host.asked.length === 2));
  host.arrive();
  assert.ok(await live.until(() => partyOn(), 1500));
  fine();
});

test('one destroyed in the middle of a party leaves none on', async () => {
  await start(['clawd', 'duck']);
  live.runtime.commands.startParty(live.all.clawd);
  assert.ok(await live.until(() => partyOn(), 1500));
  const P = partyOn();
  await live.stop();
  assert.deepEqual([partyOn(), hooks.beat(clockNow()), P.on], [null, null, false]);
});

// ---------- hosts that have it from the start ----------
test('without a way to bring it it is here from the start, and nothing waits', async () => {
  await start(['clawd']);
  const { commands } = live.runtime, { clawd } = live.all;
  await live.until(() => clawd.idle);
  commands.startParty(clawd);
  assert.ok(!clawd.idle, 'it begins in the same call');
  assert.ok(await live.until(() => clawd.hosting));
  commands.run(clawd, async () => {});
  await live.until(() => clawd.idle);
  due();
  assert.ok(await live.until(() => clawd.hosting, 60), 'and one alone has parties of its own');
});

// ---------- the website's build ----------
test('the website has one copy of it, in a file no companion brings, and everyone dances at its party', async t => {
  const { parts, files, script, text, holding, takeModules } = await website(t);
  const its = files.find(name => /^together-[A-Z0-9]{8}\.js$/.test(name));
  assert.deepEqual(await holding('engine/together.js'), ['companions/' + its]);
  assert.deepEqual(await holding('engine/party-props.js'), ['companions/' + its], 'the speaker and lights come with the party');
  assert.deepEqual(await holding('engine/party.js'), ['c.js'], 'and who has a party on is known to the script alone');
  assert.ok(script.includes('together,' + its.slice(-11, -3)), 'the script knows its name');
  assert.deepEqual(files.filter(name => name !== its && text.get(name).includes(its)), [], 'nobody else brings it');
  // Its party, in a runtime that has everything else from the start.
  await takeModules();
  let brought = null;
  await start(['clawd', 'duck'], async () => (brought = await import(pathToFileURL(path.join(parts, its)))));
  live.runtime.commands.startParty(live.all.clawd);
  assert.ok(await live.until(() => partyOn()?.host === live.all.clawd, 1500));
  assert.notEqual(brought.party, theGames.party, '(the build\'s own, not the repository\'s)');
  assert.ok(await live.until(() => live.all.duck.idle === false && live.cast.every(me => !live.runtime.inspect.free(me))));
  fine();
});

test('the build stops when anybody else imports it, or the fights, and says what to do instead', t => {
  for (const [who, line, says] of [
    ['engine/abilities/peekaboo.js', "import { partyOn } from '../together.js'; globalThis.on = partyOn;", /Only runtime\/together\.js brings engine\/together\.js.*engine\/party\.js/],
    ['engine/acts.js', "import { dance } from './together.js'; globalThis.on = dance;", /Only runtime\/together\.js brings engine\/together\.js.*by way of the runtime/],
    ['web/directed.js', "import { dance as theirs } from '../engine/together.js'; globalThis.on = theirs;", /Only runtime\/together\.js brings engine\/together\.js/],
    ['engine/acts.js', "import { duel } from './fights.js'; globalThis.on = duel;", /Only runtime\/fights\.js brings engine\/fights\.js.*engine\/duel\.js/],
  ]) {
    assert.throws(() => buildWith(t, [], ['bit'], tree => appendFileSync(path.join(tree, who), `\n${line}\n`)), e => says.test(e.stderr) && e.stderr.includes(path.basename(who)), who);
  }
});
