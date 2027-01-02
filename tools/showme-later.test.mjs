// A host that brings what plays a Show me only with the first one (runtime/showme-play.js; the website does): what can be asked
// before it's here, what goes on until it is, and what happens when it never comes.
// Run: node --test tools/showme-later.test.mjs
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync } from 'node:fs';
import path from 'node:path';
import { setImmediate } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { startLive, design } from './live-runtime.mjs';
import { answer as answerIn, pickUp as pickUpIn, sender as bringing, website } from './lib/comes-later.mjs';
import { buildWith } from './lib/build-with.mjs';
import { fightOf, nameOf } from './lib/drawn-fights.mjs';
import { leaningOf } from './lib/our-plays.mjs';

const { duelOn } = await import('../engine/duel.js');
const { wait } = await import('../engine/core.js');
const theFights = await import('../engine/fights.js');
const thePlayer = await import('../runtime/showme-play.js');

const warn = console.warn;
let live = null, warnings = [], events = [];
console.warn = (...words) => { warnings.push(words.join(' ')); };
afterEach(async () => { await live?.stop(); live = null; warnings = []; assert.equal(duelOn(), null); });
process.on('exit', () => { console.warn = warn; });

const PLAYED = { played: true, reason: null }, not = reason => ({ played: false, reason });
const sender = () => bringing(thePlayer), answer = shown => answerIn(live, shown), pickUp = id => pickUpIn(live, id);
// `ids` are here, and on screen unless the options say who is. events: every Show me that began or was over, "duck think on".
const start = async (ids, showMe, { options, ...more } = {}) => {
  live = await startLive({ designs: Object.fromEntries(ids.map(id => [id, design(id)])), ...(showMe && { showMe }), ...more, options: { companions: ids, gatherings: 'never', ...options } });
  events = [];
  live.runtime.on('showMe', ({ id, key, playing }) => events.push(`${id} ${key} ${playing ? 'on' : 'off'}`));
  return live.runtime.showMe;
};
const here = () => live.cast.map(me => me.design.id).sort().join();
const over = async (shown, most = 3000) => { let said = null; shown.then(a => { said = a; }); assert.ok(await live.until(() => said, most)); return said; };
const fine = (said = 0) => assert.deepEqual([live.errors, live.failed(), warnings.length], [[], [], said]);

// ---------- in a person's hand ----------
for (const id of ['elf', 'santa']) test(`${id === 'elf' ? 'whoever is asked' : 'the one it would do it with'} is in a person's hand: it stays there, and nothing is played`, async () => {
  const showMe = await start(['elf', 'santa']), letGo = await pickUp(id);
  assert.deepEqual(await over(showMe.play('elf', 'helpsanta')), not('replaced'));
  await live.step(30);
  assert.deepEqual([live.all[id].held, events], [true, []]);
  letGo();
  fine();
});

// ---------- before the first ----------
test('what there is to show, and who could take part, is known without it', async () => {
  const ask = showMe => ['clawd', 'elf', 'duck'].flatMap(id => showMe.list(id).map(entry => [id, entry, showMe.partners(id, entry.key), showMe.partner(id, entry.key)]));
  const wanted = ask(await start(['clawd', 'elf', 'santa', 'duck']));
  assert.ok(wanted.length > 40 && wanted.some(([, entry, , partner]) => !entry.partner && partner === 'santa'));
  await live.stop();
  const host = sender();
  assert.deepEqual(ask(await start(['clawd', 'elf', 'santa', 'duck'], host.from)), wanted);
  await live.step(300);
  assert.equal(host.asked.length, 0, 'and nobody asks for it but a Show me');
  fine();
});

test('the first one brings it and plays once it is here, and everybody goes on with their life until then', async () => {
  const host = sender(), showMe = await start(['clawd', 'duck'], host.from);
  let still = 0;
  live.runtime.on('frame', () => { if (live.cast.every(me => me.idle)) still++; });
  const shown = showMe.play('duck', 'think');
  await live.step(600);
  assert.deepEqual([host.asked.length, events, here()], [1, [], 'clawd,duck']);
  assert.ok(still < 580, `they do something all the while (${still} of 600 frames nobody did)`);
  host.arrive();
  await setImmediate();
  assert.deepEqual(events, ['duck think on'], 'it begins at once');
  assert.deepEqual(await over(shown), PLAYED);
  // (Another companion, and another move: it's here now.)
  assert.deepEqual([await over(showMe.play('clawd', 'far')), await showMe.bring()], [PLAYED, true]);
  assert.deepEqual([host.asked.length, events], [1, ['duck think on', 'duck think off', 'clawd far on', 'clawd far off']]);
  fine();
});

test('a host can have it brought before anybody asks: then the first one waits for nothing', async () => {
  const host = sender(), showMe = await start(['duck'], host.from), brought = showMe.bring();
  await live.step(5);
  host.arrive();
  assert.equal(await brought, true);
  const shown = showMe.play('duck', 'think');
  await setImmediate();
  assert.deepEqual(events, ['duck think on']);
  assert.deepEqual([await over(shown), host.asked.length], [PLAYED, 1]);
  fine();
});

test('what isn\'t there to show is refused as ever, before it is here and after', async () => {
  const host = sender(), showMe = await start(['duck', 'bit'], host.from, { options: { companions: ['duck'] } });
  const refused = async () => {
    await assert.rejects(showMe.play('nobody', 'think'), /Unknown companion/);
    return [await showMe.play('duck', 'no such thing'), await showMe.play('duck', 'fight.duel', { with: 'duck' }), await showMe.play('bit', 'think', { elsewhere: ['bit'] })];
  };
  const wanted = [not('unknown'), not('partner'), not('elsewhere')];
  assert.deepEqual(await refused(), wanted);
  host.arrive();
  await live.step(2);
  assert.deepEqual(await refused(), wanted);
  assert.deepEqual([events, here(), host.asked.length], [[], 'duck', 1]);
  fine();
});

// ---------- several while it loads ----------
test('two asked for while it loads both play, and it is asked for once', async () => {
  const host = sender(), showMe = await start(['clawd', 'duck'], host.from);
  const one = showMe.play('duck', 'think');
  await live.step(20);
  const other = showMe.play('clawd', 'far');
  await live.step(20);
  host.arrive();
  await setImmediate();
  assert.deepEqual([events, host.asked.length], [['duck think on', 'clawd far on'], 1]);
  assert.deepEqual([await over(one), await over(other)], [PLAYED, PLAYED]);
  fine();
});

test('a late party stays over even after the walk that took its place has ended', async () => {
  const games = bringing(await import('../engine/together.js'));
  const showMe = await start(['clawd', 'bit'], null, { together: games.from });
  const party = showMe.play('clawd', 'party.host');
  assert.deepEqual(await over(showMe.play('clawd', 'near')), PLAYED);
  games.arrive();
  assert.deepEqual(await answer(party), not('replaced'));
  assert.deepEqual(events, ['clawd near on', 'clawd near off']);
  fine();
});

test('of two for the same companion the later one counts, also when only the earlier one needed more', async () => {
  const host = sender(), showMe = await start(['duck', 'bit'], host.from);
  const first = showMe.play('duck', 'think'), second = showMe.play('duck', 'nap');
  await live.step(5);
  host.arrive();
  assert.deepEqual(await answer(first), not('replaced'));
  assert.ok(await live.until(() => live.all.duck.sleeping));
  assert.deepEqual(await over(second), PLAYED);
  fine();
  await live.stop();
  // A duel waits for the fights as well: once those come, the nap goes on.
  const player = sender(), fights = bringing(theFights), again = await start(['duck', 'bit'], player.from, { fights: fights.from });
  const duel = again.play('duck', 'fight.duel', { with: 'bit' });
  await live.step(5);
  again.play('duck', 'nap');
  await live.step(5);
  player.arrive();
  assert.ok(await live.until(() => live.all.duck.sleeping));
  fights.arrive();
  assert.deepEqual(await answer(duel), not('replaced'));
  await live.step(30);
  assert.deepEqual([live.all.duck.sleeping, duelOn(), events.includes('duck fight.duel on')], [true, null, false], 'it naps on');
  fine();
});

for (const [who, id] of [['the one it is of', 'elf'], ['the friend it needs', 'santa']]) {
  test(`while it loads, ${who} is picked up and stays in the hand, or is taken off and stays off`, async () => {
    for (const how of ['picked up', 'taken off']) {
      const host = sender(), showMe = await start(['elf', 'santa'], host.from), shown = showMe.play('elf', 'helpsanta');
      await live.step(5);
      if (how === 'picked up') await pickUp(id); else live.runtime.setOnScreen(id, false);
      host.arrive();
      assert.deepEqual(await answer(shown), not('replaced'), how);
      await live.step(30);
      assert.deepEqual([live.all[id].held, live.cast.includes(live.all[id]), events], how === 'picked up' ? [true, true, []] : [false, false, []]);
      fine();
      await live.stop();
    }
  });
}

// ---------- an attack somebody drew ----------
const drawn = fightOf(design('bit')), nowAndThen = leaningOf(design('bit'), 'idle');
for (const [how, before, after] of [['an attack somebody drew is deleted', drawn, []], ['an attack somebody drew is made one for now and then', drawn, [nowAndThen]], ['one for now and then is made an attack', nowAndThen, [drawn]]]) {
  test(`while it loads, ${how}: nobody stops what they do, and nothing comes in its place`, async () => {
    const player = sender(), fights = bringing(theFights), showMe = await start(['bit', 'dino'], player.from, { fights: fights.from }), busy = new Set(['bit', 'dino']);
    live.runtime.setOwn('bit', { animations: [before] });
    for (const id of ['bit', 'dino']) live.runtime.commands.run(live.all[id], async g => { try { await wait(60000, g); } finally { busy.delete(id); } });
    await live.step(10);
    const shown = showMe.play('bit', nameOf(design('bit'), before));
    await live.step(5);
    assert.deepEqual([player.asked.length, fights.asked.length, busy.size], [1, before === drawn ? 1 : 0, 2]);
    live.runtime.setOwn('bit', { animations: after });
    player.arrive();
    if (before === drawn) fights.arrive();
    assert.deepEqual(await answer(shown), not('unknown'));
    await live.step(30);
    assert.deepEqual([[...busy].join(), events, duelOn()], ['bit,dino', [], null]);
    fine();
  });
}

// ---------- when it can't be had ----------
test('a Show me says so when it can\'t be had, brings nobody, and the next one asks again, at once', async () => {
  const host = sender(), showMe = await start(['duck', 'bit'], host.from, { options: { companions: ['duck'] } });
  for (const [n, [id, key]] of [['duck', 'think'], ['bit', 'poppixel'], ['duck', 'fight.duel']].entries()) {
    const shown = showMe.play(id, key), asked = host.asked.length;
    assert.equal(asked, n + 1, `${id} ${key}`);
    await live.step(5);
    host.fail();
    assert.deepEqual(await shown, not('failed'), key);
    assert.deepEqual([here(), host.asked.length], ['duck', asked]);
  }
  await live.step(60);
  assert.equal(await showMe.run('duck', 'no such thing'), false);
  assert.ok(showMe.list('duck').length > 10, 'the menu still has them all');
  assert.equal(warnings.length, 1, 'said once');
  assert.match(warnings[0], /no moves to show for now.*404/);
  const shown = showMe.play('bit', 'poppixel');
  await live.step(5);
  host.arrive();
  assert.deepEqual(await over(shown), PLAYED);
  assert.deepEqual(events, ['bit poppixel on', 'bit poppixel off']);
  fine(1);
});

// ---------- together with other things that load ----------
test('all that one needs is asked for side by side, each once, and it plays when the last is here', async () => {
  const player = sender(), fights = bringing(theFights), files = [], ids = ['duck', 'bit', 'clawd'];
  const load = wanted => new Promise((resolve, reject) => { files.push({ ids: wanted.join(), reject, arrive: () => resolve(Object.fromEntries(wanted.map(id => [id, design(id)]))) }); });
  const showMe = await start(['clawd'], player.from, { fights: fights.from, load, catalog: ids.map(id => ({ id, name: id, group: 'Others' })) });
  const asked = () => [files.map(file => file.ids), fights.asked.length, player.asked.length];
  const spell = showMe.play('duck', 'fight.evil');
  assert.deepEqual(asked(), [['duck'], 1, 1], 'one that is not here, with all its key tells');
  await live.step(5);
  files[0].arrive();
  assert.ok(await live.until(() => live.runtime.isReady('duck')));
  fights.arrive();
  await live.step(5);
  assert.deepEqual([here(), events], ['clawd', []]);
  player.arrive();
  await live.step(2);
  assert.deepEqual([here(), events, asked()], ['clawd,duck', ['duck fight.evil on'], [['duck'], 1, 1]]);
  assert.ok(await live.until(() => live.all.duck.evil));
  live.all.duck.evil.until = 0;
  assert.deepEqual(await over(spell), PLAYED);
  await live.stop();
  // A partner's file is asked for as soon as it's known who that is, not only once the rest has come.
  const late = sender(), duels = bringing(theFights);
  files.length = 0;
  const again = await start(['clawd'], late.from, { fights: duels.from, load, catalog: ids.map(id => ({ id, name: id, group: 'Others' })) });
  live.runtime.ready(['bit'], { moves: false });
  files[0].arrive();
  assert.ok(await live.until(() => live.runtime.isReady('bit', { moves: false })));
  const duel = again.play('clawd', 'fight.duel', { with: 'bit' });
  await setImmediate();
  assert.deepEqual([files.map(file => file.ids), duels.asked.length, late.asked.length], [['bit', 'bit'], 1, 1]);
  late.arrive(); duels.arrive(); files[1].arrive();
  assert.ok(await live.until(() => duelOn()));
  assert.deepEqual(await over(duel), PLAYED);
  assert.deepEqual([files.length, duels.asked.length, late.asked.length], [2, 1, 1]);
  fine();
});

// ---------- visitors ----------
test('one not on screen comes once it is here, plays and leaves again by its own way', async () => {
  const host = sender(), showMe = await start(['clawd', 'duck'], host.from, { options: { companions: ['clawd'] } });
  const visits = () => live.changes.filter(c => c.type === 'visit' || c.type === 'onScreen').map(c => `${c.type} ${c.id} ${c.on}`), shown = showMe.play('duck', 'think');
  await live.step(100);
  assert.deepEqual([here(), visits()], ['clawd', []], 'not before');
  host.arrive();
  await setImmediate();
  assert.equal(here(), 'clawd,duck');
  assert.deepEqual(await over(shown), PLAYED);
  assert.equal(here(), 'clawd,duck', 'it has a way to go first');
  assert.deepEqual(live.runtime.getOptions().companions, ['clawd']);
  const x = live.all.duck.x;
  await live.step(20);
  assert.notEqual(live.all.duck.x, x);
  assert.ok(await live.until(() => here() === 'clawd', 3000));
  assert.deepEqual(visits(), ['visit duck true', 'visit duck false']);
  fine();
});

// ---------- a runtime that goes while it comes ----------
test('a stalled player times out without playing when the file eventually arrives', async t => {
  const host = sender(), showMe = await start(['duck'], host.from);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let answer;
  showMe.play('duck', 'think').then(result => { answer = result; });
  await setImmediate();
  assert.equal(host.asked.length, 1);
  t.mock.timers.tick(30000);
  t.mock.timers.reset();
  await setImmediate();
  assert.deepEqual(answer, not('failed'));
  host.arrive();
  await setImmediate();
  assert.deepEqual(events, []);
});

test('out of sight, where a Show me wakes everybody, it says that something could not be had, and not that they are paused', async () => {
  const host = sender(), showMe = await start(['duck'], host.from);
  live.runtime.pause();
  let woken = 0;
  const wake = () => { woken++; live.runtime.resume(); };
  const asked = showMe.play('duck', 'think', { wake }), without = showMe.play('duck', 'think');
  await setImmediate();
  host.fail();
  assert.deepEqual([await asked, await without, woken], [not('failed'), not('paused'), 0]);
  warnings = [];
  const again = showMe.play('duck', 'think', { wake });
  await setImmediate();
  host.arrive();
  let answer;
  again.then(result => { answer = result; });
  assert.ok(await live.until(() => answer));
  assert.deepEqual([answer, woken], [{ played: true, reason: null }, 1]);
});

test('a runtime destroyed while it comes leaves nothing behind, and the next one has its Show me', async () => {
  const host = sender(), showMe = await start(['clawd', 'duck'], host.from, { options: { companions: ['clawd'] } });
  const shown = ['clawd', 'duck'].map(id => showMe.play(id, 'think')), brought = showMe.bring();
  await live.step(5);
  const { errors, all, changes } = live;
  await live.stop();
  assert.deepEqual(await Promise.race([Promise.all(shown), setImmediate('waiting')]), [not('paused'), not('paused')]);
  host.arrive();
  assert.deepEqual([await Promise.all(shown), await brought, events, errors], [[not('paused'), not('paused')], true, [], []]);
  assert.deepEqual([all.clawd.held, changes.filter(c => c.type === 'visit')], [false, []]);
  // ... and when it can't be had after that: the answer is the same.
  const other = sender(), gone = (await start(['duck'], other.from)).play('duck', 'think');
  await live.step(5);
  await live.stop();
  other.fail();
  assert.deepEqual(await gone, not('paused'));
  await setImmediate();                                      // (nobody waited for it any more: the warning that it can't be had comes after the answer)
  warnings = [];
  const next = await start(['duck'], host.from), again = next.play('duck', 'think');
  assert.equal(host.asked.length, 2);
  host.arrive();
  assert.deepEqual(await over(again), PLAYED);
  fine();
});

test('one destroyed in the middle of a Show me ends it', async () => {
  const host = sender(), showMe = await start(['clawd', 'duck'], host.from, { options: { companions: ['clawd'] } }), shown = showMe.play('duck', 'nap');
  host.arrive();
  assert.ok(await live.until(() => live.all.duck.sleeping));
  await live.stop();
  assert.equal((await shown).reason, null);
  assert.deepEqual([live.cast.length, events], [0, ['duck nap on', 'duck nap off']]);
});

// ---------- hosts that have it from the start ----------
test('without a way to bring it it is here from the start: it begins before the next frame', async () => {
  const showMe = await start(['clawd', 'duck', 'bit'], null, { options: { companions: ['clawd', 'bit'] } });
  let frames = 0;
  live.runtime.on('frame', () => { frames++; });
  for (const [id, key] of [['clawd', 'far'], ['duck', 'think'], ['clawd', 'todosteps'], ['clawd', 'dance.step'], ['bit', 'fight.duel']]) {
    const at = frames, shown = showMe.play(id, key);
    await setImmediate();
    assert.deepEqual([events.pop(), frames - at, here().includes(id)], [`${id} ${key} on`, 0, true]);
    assert.deepEqual(await over(shown), PLAYED);
  }
  fine();
});

// ---------- the website's build ----------
test('the website has one copy of it, in one file nobody else brings, and it plays with the script\'s own engine', async t => {
  const { parts, files, script, text, holding, takeModules } = await website(t);
  const its = files.filter(name => name.startsWith('showme-'));
  assert.equal(its.length, 1);
  assert.match(its[0], /^showme-[A-Z0-9]{8}\.js$/);
  assert.deepEqual(await holding('runtime/showme-play.js'), ['companions/' + its[0]]);
  assert.deepEqual([await holding('runtime/showme.js'), (await holding('engine/skywindows.js')).length], [['c.js'], 1], 'what there is to show is in the script, and the sky windows are still in one place');
  assert.ok(script.includes('showme,' + its[0].slice(-11, -3)), 'the script knows its name');
  assert.deepEqual(files.filter(name => name !== its[0] && text.get(name).includes(its[0])), [], 'nobody else brings it');
  assert.deepEqual([text.get(its[0]).includes('edge:past'), script.includes('edge:past')], [true, false], 'the way off the page comes with it, not with the script');
  assert.doesNotMatch(text.get(its[0]), /(from|import)\s*"/, 'and it brings no other file along: one request');
  await takeModules();
  let brought = null;
  const showMe = await start(['clawd', 'duck'], async () => (brought = await import(pathToFileURL(path.join(parts, its[0])))), { options: { companions: ['clawd'] } });
  const shown = showMe.play('duck', 'nap');
  assert.ok(await live.until(() => live.all.duck.sleeping, 1500));
  assert.notEqual(brought.createPlayer, thePlayer.createPlayer, '(the build\'s own, not the repository\'s)');
  assert.deepEqual(await over(shown), PLAYED);
  assert.ok(await live.until(() => here() === 'clawd', 3000));
  fine();
});

test('the build stops when anybody else imports it, and says what to do instead', t => {
  for (const [who, line] of [
    ['engine/acts.js', "import { createPlayer } from '../runtime/showme-play.js'; globalThis.on = createPlayer;"],
    ['web/directed.js', "import * as player from '../runtime/showme-play.js'; globalThis.on = player;"],
  ]) {
    assert.throws(() => buildWith(t, [], ['bit'], tree => appendFileSync(path.join(tree, who), `\n${line}\n`)),
      e => /Only runtime\/showme\.js brings runtime\/showme-play\.js.*by way of the runtime/.test(e.stderr) && e.stderr.includes(path.basename(who)), who);
  }
});
