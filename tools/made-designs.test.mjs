// Companions that come and go while the runtime runs, and the ones a start has to do without.
// node --test tools/made-designs.test.mjs
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { startLive, design } from './live-runtime.mjs';
import { loadApart } from '../engine/load-apart.js';

let live = null;
afterEach(async () => { await live?.stop(); live = null; });

const calm = { alive: false, gatherings: 'never' };
const designs = ids => Object.fromEntries(ids.map(id => [id, design(id)]));
const ids = () => live.cast.map(c => c.design.id);
const list = value => ({ onScreen: JSON.stringify(value) });
const savedList = () => JSON.parse(live.saved.get('onScreen'));

// ---------- the saved list of who is on screen ----------
// A host that brings companions when they're needed, as the website does. `slow`: these take until
// arrive(id) (or lose(id): they can't be had).
function onDemand(here, everyone, saved, slow = []) {
  const settle = {}, waits = Object.fromEntries(slow.map(id => [id, new Promise((done, fail) => { settle[id] = { done, fail }; })]));
  const load = async wanted => { await Promise.all(wanted.map(id => waits[id])); return designs(wanted); };
  return startLive({ designs: designs(here), saved: list(saved), catalog: everyone.map(id => ({ id, name: id })), load, options: calm })
    .then(host => Object.assign(host, { arrive: id => settle[id].done(), lose: id => settle[id].fail(new Error('no ' + id)) }));
}

test('one carried in from another screen stays when what was asked for before has loaded', async () => {
  live = await onDemand(['bit', 'clippy', 'clawd'], ['bit', 'duck', 'clippy', 'clawd'], ['bit', 'clippy', 'clawd'], ['duck']);
  live.runtime.setOptions({ companions: ['duck'] });
  assert.deepEqual(ids(), []);
  const { commands } = live.runtime;
  assert.deepEqual([commands.drop('bit', { x: 200, y: 100 }), commands.hold('clippy', { x: 300, y: 100, pointerId: 1 }), commands.enter('clawd', { side: 'left' })], [true, true, true]);
  live.arrive('duck');
  assert.ok(await live.until(() => ids().includes('duck')));
  assert.deepEqual(ids().sort(), ['bit', 'clawd', 'clippy', 'duck']);
});

for (const how of ['remove', 'leave']) {
  test(`a late list cannot bring back one handed to another screen by ${how}`, async () => {
    live = await onDemand(['clawd'], ['clawd', 'duck'], ['clawd'], ['duck']);
    const { commands } = live.runtime;
    assert.ok(await live.until(() => live.all.clawd.idle));
    live.runtime.setOptions({ companions: ['clawd', 'duck'] });
    if (how === 'remove') commands.remove('clawd');
    else {
      const left = commands.leave('clawd', 'bottom');
      assert.ok(await live.until(() => !ids().includes('clawd')));
      assert.ok(await left);
    }
    assert.deepEqual(ids(), []);
    live.arrive('duck');
    assert.ok(await live.until(() => ids().includes('duck')));
    assert.deepEqual(ids(), ['duck']);
    assert.deepEqual(savedList(), ['duck']);
  });
}

test('an unknown companion keeps its place in the saved list through a load and a save', async () => {
  live = await onDemand(['bit'], ['bit', 'duck', 'clippy'], ['bit', 'mine', 'duck']);
  assert.ok(await live.until(() => ids().includes('duck')), 'the saved one comes once it has loaded');
  assert.deepEqual(savedList(), ['bit', 'mine', 'duck']);
  await Promise.all([live.runtime.setOnScreen('clippy', true), live.step(5)]);
  live.runtime.setOnScreen('bit', false);
  assert.deepEqual(savedList(), ['mine', 'duck', 'clippy']);
  assert.deepEqual(live.runtime.getOptions().companions, ['duck', 'clippy'], 'it is not said to be on screen');
});

test('one still loading, or that could not be had, keeps its place until a person takes it off', async () => {
  live = await onDemand(['bit', 'clippy'], ['bit', 'duck', 'clawd', 'clippy'], ['duck', 'bit', 'clawd'], ['duck', 'clawd']);
  live.runtime.setOnScreen('clippy', true);
  assert.deepEqual(savedList(), ['duck', 'bit', 'clawd', 'clippy']);
  live.arrive('duck'); live.lose('clawd');
  assert.ok(await live.until(() => ids().includes('duck')));
  assert.deepEqual(savedList(), ['duck', 'bit', 'clawd', 'clippy']);
  live.runtime.setOnScreen('clawd', false);
  live.runtime.setOnScreen('bit', false);
  assert.deepEqual(savedList(), ['duck', 'clippy']);
});

test('one that comes back is in its place in the saved list, not at its end', async () => {
  live = await onDemand(['bit', 'clippy'], ['bit', 'duck', 'clippy'], ['duck', 'bit', 'clippy'], ['duck']);
  live.arrive('duck');
  assert.ok(await live.until(() => ids().includes('duck')), 'loaded late');
  assert.deepEqual(savedList(), ['duck', 'bit', 'clippy']);
  live.runtime.commands.run(live.all.duck, async () => { throw new Error('broken'); });
  assert.ok(await live.until(() => !ids().includes('duck')), 'failed');
  live.runtime.setOnScreen('duck', true);
  assert.deepEqual(savedList(), ['duck', 'bit', 'clippy']);
  live.runtime.setOnScreen('duck', false); live.runtime.setOnScreen('duck', true);
  assert.deepEqual(savedList(), ['bit', 'clippy', 'duck'], 'taken off by a person and put on again, it is the newest');
});

test('a list of only unknown ones counts as none, and is kept', async () => {
  live = await startLive({ designs: designs(['bit', 'duck']), saved: list(['mine', 'yours']), options: calm });
  assert.deepEqual(ids(), ['bit']);
  live.runtime.setOnScreen('duck', true);
  assert.deepEqual(savedList(), ['mine', 'yours', 'bit', 'duck']);
});

test('a person takes someone off: also one that is only in the list', async () => {
  live = await startLive({ designs: designs(['bit', 'duck']), saved: list(['bit', 'mine', 'duck', 'yours']), options: calm });
  live.runtime.setOnScreen('duck', false);
  live.runtime.setOnScreen('mine', false);
  assert.deepEqual(savedList(), ['bit', 'yours']);
  live.runtime.setOptions({ companions: ['duck'] });
  assert.deepEqual(savedList(), ['yours', 'duck']);
  assert.throws(() => live.runtime.setOnScreen('nobody', false), /Unknown companion/);
});

test('one whose files are still on their way, or never came, can be taken off, and stays off', async () => {
  let bring;
  live = await startLive({ designs: designs(['bit']), catalog: ['bit', 'duck', 'lost'].map(id => ({ id, name: id })), options: calm,
    load: ([id]) => (id === 'lost' ? Promise.reject(new Error('no file')) : new Promise(done => { bring = () => done(designs([id])); })) });
  await assert.rejects(live.runtime.setOnScreen('lost', true), /Could not load: lost/);
  live.runtime.setOnScreen('lost', false);
  const comes = live.runtime.setOnScreen('duck', true);
  live.runtime.setOnScreen('duck', false);
  bring();
  await comes;
  assert.deepEqual(ids(), ['bit']);
  live.runtime.setOnScreen('duck', true);
  assert.deepEqual(ids(), ['bit', 'duck']);
});

test('a host that says who starts still keeps the unknown ones', async () => {
  live = await startLive({ designs: designs(['bit', 'duck']), saved: list(['duck', 'mine']), options: { ...calm, companions: ['bit'] } });
  assert.deepEqual(ids(), ['bit']);
  live.runtime.setOnScreen('duck', true);
  assert.deepEqual(savedList(), ['duck', 'mine', 'bit']);
});

test('an empty list stays empty', async () => {
  live = await startLive({ designs: designs(['bit']), saved: list([]), options: calm });
  assert.deepEqual(ids(), []);
});

// ---------- a start without the ones that can't be loaded ----------
const lost = id => ({ ...design('duck'), id, name: id, moves: { ...design('duck').moves, idle: ['nosuchmove'] } });
const empty = id => ({ id, name: id });

test('at the start each design loads on its own', async () => {
  const all = { bit: design('bit'), lost: lost('lost'), empty: empty('empty'), duck: design('duck') };
  live = await startLive({ designs: all, saved: list(['lost', 'bit', 'empty', 'duck']), options: calm });
  await live.step(5);
  assert.deepEqual(ids(), ['bit', 'duck']);
  assert.deepEqual(live.failed().map(c => c.id).sort(), ['empty', 'lost']);
  assert.match(live.failed().find(c => c.id === 'lost').text, /nosuchmove/);
  assert.equal(live.errors.length, 2);
  assert.deepEqual(live.runtime.getCompanions(), ['bit', 'duck']);
  assert.deepEqual(live.runtime.catalog().map(c => c.id), ['bit', 'duck']);
  live.runtime.setOnScreen('duck', false);
  assert.deepEqual(savedList(), ['lost', 'bit', 'empty'], 'a start without them loses no one');
});

test('with none of them there is no runtime, and the next one can start', async () => {
  await assert.rejects(startLive({ designs: { lost: lost('lost') }, options: calm }), /nosuchmove/);
  live = await startLive({ designs: designs(['bit']), options: calm });
  assert.deepEqual(ids(), ['bit']);
});

test('one that cannot be loaded later does not keep the others away', async () => {
  const later = { duck: design('duck'), lost: lost('lost') };
  live = await startLive({ designs: designs(['bit']), saved: list(['bit', 'lost', 'duck']), catalog: ['bit', 'lost', 'duck'].map(id => ({ id, name: id })),
    load: async wanted => Object.fromEntries(wanted.map(id => [id, later[id]])), options: calm });
  assert.ok(await live.until(() => ids().includes('duck')));
  assert.deepEqual(live.failed().map(c => c.id), ['lost']);
  assert.deepEqual(savedList(), ['bit', 'lost', 'duck']);
  await assert.rejects(live.runtime.ready(['duck', 'lost']), e => /Could not load: lost/.test(e.message) && /nosuchmove/.test(e.cause.message));
  later.lost = { ...design('clippy'), id: 'lost' };
  await Promise.all([live.runtime.setOnScreen('lost', true), live.step(5)]);
  assert.deepEqual(ids(), ['bit', 'lost', 'duck'], 'asked again, it can come, to its place');
});

// A host whose load() fails as a whole when it can't have one of them.
const allOrNone = bad => async wanted => { if (wanted.some(id => bad.includes(id))) throw new Error('no ' + bad); return designs(wanted); };
test('one that cannot be had costs only itself when several are chosen at once', async () => {
  const everyone = ['bit', 'duck', 'clippy', 'clawd'].map(id => ({ id, name: id })), asked = [];
  const load = allOrNone(['clippy']);
  live = await startLive({ designs: designs(['bit']), catalog: everyone, options: calm,
    load: (wanted, how) => { asked.push(wanted.join()); return load(wanted, how); } });
  live.runtime.setOptions({ companions: ['duck', 'clippy', 'clawd'] });
  await live.step(5);
  assert.deepEqual(ids(), ['duck', 'clawd']);
  assert.deepEqual(live.failed(), [{ type: 'failed', id: 'clippy', text: 'no clippy' }]);
  assert.deepEqual(asked, ['duck,clippy,clawd', 'duck', 'clippy', 'clawd'], 'one by one only when all at once fails');
  await assert.rejects(live.runtime.ready(['clippy']), e => /Could not load: clippy/.test(e.message) && /no clippy/.test(e.cause.message));
});

test('they stand in the order they were asked for, whichever file came first', async () => {
  const everyone = ['bit', 'duck', 'clippy', 'clawd'].map(id => ({ id, name: id }));
  const load = async wanted => designs([...wanted].reverse());                 // the last one asked for is there first
  live = await startLive({ designs: designs(['bit']), saved: list([]), catalog: everyone, options: calm, load });
  live.runtime.setOptions({ companions: ['duck', 'bit', 'clippy'] });           // (bit is here already)
  await live.step(5);
  assert.deepEqual(ids(), ['duck', 'bit', 'clippy']);
  assert.deepEqual(savedList(), ['duck', 'bit', 'clippy']);
  await Promise.all([live.runtime.setOnScreen('clawd', true), live.step(5)]);
  live.runtime.setOnScreen('duck', false); live.runtime.setOnScreen('duck', true);
  assert.deepEqual(ids(), ['bit', 'clippy', 'clawd', 'duck'], 'put on by hand, it comes last');
  assert.deepEqual(savedList(), ['bit', 'clippy', 'clawd', 'duck']);
});

test('at the start too', async () => {
  live = await onDemand(['bit'], ['bit', 'duck', 'clippy'], ['duck', 'bit', 'clippy'], ['duck', 'clippy']);
  live.arrive('clippy');
  assert.ok(await live.until(() => ids().includes('clippy')));
  live.arrive('duck');
  assert.ok(await live.until(() => ids().includes('duck')));
  assert.deepEqual(ids(), ['duck', 'bit', 'clippy']);
  assert.deepEqual(savedList(), ['duck', 'bit', 'clippy']);
});

test('one whose move is missing costs only itself when several are chosen at once', async () => {
  const later = { ...designs(['duck']), lost: lost('lost') };
  live = await startLive({ designs: designs(['bit']), catalog: ['bit', 'duck', 'lost'].map(id => ({ id, name: id })), options: calm,
    load: async wanted => Object.fromEntries(wanted.map(id => [id, later[id]])) });
  live.runtime.setOptions({ companions: ['duck', 'lost'] });
  assert.ok(await live.until(() => live.failed().length));
  assert.deepEqual(ids(), ['duck']);
  assert.deepEqual(live.failed().map(c => c.id), ['lost']);
});

test('what a host loads before the start comes without the ones it cannot have', async () => {
  const missed = new Map();
  const found = await loadApart(allOrNone(['clippy']), ['bit', 'clippy', 'duck'], {}, missed);
  assert.deepEqual(Object.keys(found), ['bit', 'duck']);
  assert.deepEqual([...missed].map(([id, e]) => [id, e.message]), [['clippy', 'no clippy']]);
  assert.deepEqual(await loadApart(() => assert.fail('nothing to ask for'), []), {});
});

// ---------- adding, replacing, removing ----------
const { wait, tick } = await import('../engine/core.js');
const { props } = await import('../engine/stage.js');
const { designFor } = await import('../engine/abilities.js');
const { FLOOR } = await import('../engine/world.js');
const { travelTo } = await import('../engine/travel.js');
const { ride } = await import('../engine/abilities/hitchhike.js');
const fights = await import('../engine/fights.js');
const together = await import('../engine/together.js');

const INK = '#12AB34';                                         // a color no companion has
// A companion of a person's own: a duck by another name, its body in this color.
const made = (id = 'mine', color = INK, change = {}) => {
  const d = design('duck');
  return { ...d, id, name: 'Mine', body: { ...d.body, palette: { ...d.body.palette, [d.body.main]: color } }, ...change };
};
async function stage(ids, options = {}, more = {}) {
  live = await startLive({ designs: designs(ids), options: { companions: ids, ...calm, ...options }, ...more });
  await live.step(60);
  return live.all;
}
async function add(d, on = true) {
  const added = live.runtime.addDesign(d);
  await live.step(2);
  assert.equal(await added, true);
  if (on) { live.runtime.setOnScreen(d.id, true); await live.step(60); }
  return live.all[d.id];
}
async function replace(id, d) {
  return (await Promise.all([live.runtime.replaceDesign(id, d), live.step(3)]))[0];
}
const walks = me => live.runtime.commands.run(me, g => travelTo({ ledge: FLOOR, dx: me.x > 600 ? 200 : 900, rest: 'stand' }, g, 'walk'));
const FREED = 10;                                              // frames in which what was cut short has stopped
const heard = type => live.changes.filter(c => c.type === type);
// It rests, moves when told to, and is drawn anew.
async function goesOn(me) {
  assert.ok(live.cast.includes(me), `${me.design.id} is on screen`);
  assert.ok(await live.until(() => me.idle, 1800), `${me.design.id} gets back to resting`);   // (a party it gives may go on for half a minute)
  assert.ok(me.anchor && !me.riding && !me.held, `${me.design.id} stands on something`);
  let done = false;
  live.runtime.commands.run(me, async g => { for (let i = 0; i < 10; i++) await tick(g); done = true; });
  await live.step(2);
  const box = me.bbox;
  await live.step(18);
  assert.ok(done && me.bbox && me.bbox !== box, `${me.design.id} moves and is drawn`);
}
// Nothing of it is left, and the others go on with nothing wrong.
async function gone(id, me, ...others) {
  assert.ok(!live.cast.includes(me) && !live.all[id]);
  await live.step(3);
  assert.ok(![...props].some(p => p.owner === me), 'its things are gone');
  assert.ok(!live.runtime.getCompanions().includes(id) && !live.runtime.catalog().some(c => c.id === id));
  assert.equal(designFor(id)(), null);
  assert.deepEqual(heard('designs').at(-1), { type: 'designs', id, how: 'removed' });
  assert.throws(() => live.runtime.setOnScreen(id, true), /Unknown companion/);
  for (const o of others) await goesOn(o);
  await live.step(60);
  assert.ok(!live.painted(INK), 'it is not drawn');
  assert.deepEqual(live.failed(), []);
  assert.deepEqual(live.errors, []);
}

test('one added is known like the others, off the screen until it is put on', async () => {
  const { bit } = await stage(['bit']);
  const me = await add(made('mine', INK, { about: 'My own.' }), false);
  assert.deepEqual(live.changes, [{ type: 'designs', id: 'mine', how: 'added' }]);
  assert.deepEqual(ids(), ['bit']);
  assert.ok(!live.painted(INK));
  assert.deepEqual(live.runtime.getCompanions(), ['bit', 'mine']);
  assert.deepEqual(live.runtime.catalog().at(-1), { id: 'mine', name: 'Mine', group: 'Mascots', about: 'My own.' });
  assert.ok(live.runtime.isReady('mine'));
  live.runtime.setOnScreen('mine', true);
  await live.step(60);
  assert.deepEqual(ids(), ['bit', 'mine']);
  assert.ok(live.painted(INK), 'it is drawn');
  assert.deepEqual(savedList(), ['bit', 'mine']);
  await goesOn(me); await goesOn(bit);
  assert.deepEqual(live.errors, []);
});

test('adding refuses an id that exists, and what is no design', async () => {
  await stage(['bit']);
  const { runtime } = live;
  await assert.rejects(runtime.addDesign(made('bit')), /There is a companion called bit already/);
  const first = runtime.addDesign(made());
  await assert.rejects(runtime.addDesign(made()), /There is a companion called mine already/);
  assert.equal(await first, true);
  for (const bad of [null, [], 'bit', {}, { id: 7 }, { id: '' }]) await assert.rejects(runtime.addDesign(bad), /needs an id/);
  await assert.rejects(runtime.addDesign(lost('lost')), /nosuchmove/);
  await assert.rejects(runtime.addDesign(empty('empty')));
  assert.deepEqual(runtime.getCompanions(), ['bit', 'mine']);
  assert.deepEqual(Object.keys(live.all), ['bit', 'mine']);
  assert.equal(designFor('empty')(), null);
  assert.equal(heard('designs').length, 1);
  assert.equal(await runtime.addDesign({ ...made('empty') }), true, 'mended, it can come');
});

test('the runtime keeps a copy: the object handed in can change', async () => {
  await stage(['bit']);
  const mine = made(), me = await add(mine);
  mine.body.palette[mine.body.main] = '#FF00FF'; mine.moves.idle.push('nosuchmove');
  await live.step(20);
  assert.ok(live.painted(INK) && !live.painted('#FF00FF'));
  await goesOn(me);
});

for (const [what, begin, ready] of [
  ['resting', () => {}, me => me.idle],
  ['walking', walks, me => me.moving],
  ['asleep', me => { live.runtime.showMe.run('mine', 'nap'); }, me => me.sleeping],
  ['held', me => { live.runtime.commands.hold('mine', { x: 300, y: 200 }); }, me => me.held],
  ['at home', me => { live.runtime.showMe.run('mine', 'home'); }, me => me.atHome],
]) {
  test(`removed while ${what}`, async () => {
    const { bit } = await stage(['bit'], {}, { home: { x: 1100, doorX: 1150, scale: 3 } }), me = await add(made());
    begin(me);
    assert.ok(await live.until(() => ready(me)), `it is ${what}`);
    await live.step(5);
    live.changes.length = 0;
    live.runtime.removeDesign('mine');
    assert.deepEqual(live.changes.filter(c => c.type !== 'showMe'), [{ type: 'onScreen', id: 'mine', on: false }, { type: 'designs', id: 'mine', how: 'removed' }]);
    assert.deepEqual(savedList(), ['bit']);
    await gone('mine', me, bit);
  });
}

// What two do together: begun by either, it ends when the made one goes, and the other goes on. (At a
// party the others live their own lives, or nobody would come; else that alone keeps them busy.)
const TOGETHER = {
  'a duel': [(a, b) => live.runtime.commands.startDuel(a, b), (a, b) => fights.duelOn() && !a.idle && !b.idle],
  'a game': [(a, b) => live.runtime.commands.runPair(a, b, together.basketball), (a, b) => !a.idle && !b.idle],
  'a party': [a => live.runtime.commands.startParty(a), (a, b) => together.partyOn() && b.dancing],
};
for (const [what, [begin, on]] of Object.entries(TOGETHER)) {
  for (const first of [true, false]) {
    test(`removed in ${what} it ${first ? 'began' : 'was asked to'}`, async () => {
      const { bit } = await stage(['bit'], { alive: what === 'a party' }), me = await add(made());
      const [a, b] = first ? [me, bit] : [bit, me];
      assert.ok(await live.until(() => a.idle || !a.moving));
      begin(a, b);
      assert.ok(await live.until(() => on(a, b)), 'it is on');
      await live.step(20);
      live.runtime.removeDesign('mine');
      await live.step(FREED);
      if (first || what !== 'a party') assert.ok(!fights.duelOn() && !together.partyOn());
      if (what !== 'a party') assert.ok(bit.idle, 'the other is free at once');
      await gone('mine', me, bit);
    });
  }
}

for (const [what, leaves] of [
  ['removed', () => live.runtime.removeDesign('mine')],
  ['taken off', () => live.runtime.setOnScreen('mine', false)],
  ['replaced', () => replace('mine', made('mine', '#AB1234'))],
  ['failing', () => { live.all.mine.pose.swap = () => { throw new Error('broken'); }; }],
]) {
  test(`one ${what} ends what several did, whoever they were waiting for`, async () => {
    const { bit, clippy } = await stage(['bit', 'clippy']);
    await add(made());
    live.runtime.commands.runGroup([bit, live.all.mine, clippy], ([a, , c]) => Promise.all([wait(30000, a), wait(30000, c)]));
    await live.step(20);
    assert.ok(!bit.idle && !clippy.idle);
    await leaves();
    await live.step(FREED);
    assert.ok(bit.idle && clippy.idle, 'both are free at once');
    await goesOn(bit); await goesOn(clippy);
  });
}

test('one that leaves later ends nothing it had already left', async () => {
  const { bit, clippy } = await stage(['bit', 'clippy']), me = await add(made());
  live.runtime.commands.runGroup([bit, me], ([a]) => wait(1000, a));
  await live.step(5);
  live.runtime.commands.runGroup([bit, clippy], ([a]) => wait(30000, a));
  await live.step(20);
  live.runtime.removeDesign('mine');
  await live.step(FREED);
  assert.ok(!bit.idle && !clippy.idle, 'the new game goes on');
});

for (const rider of [true, false]) {
  test(`removed ${rider ? 'riding on someone' : 'with someone riding on it'}`, async () => {
    const snail = { ...design('snail'), id: rider ? 'mine' : 'snail' };
    const all = await stage(rider ? ['bit', 'duck'] : ['bit', 'snail']);
    const me = await add(rider ? snail : made());
    const top = rider ? me : all.snail, below = rider ? all.duck : me;
    live.runtime.setOnScreen('bit', false);
    live.runtime.commands.runPair(top, below, (a, b) => ride(a, b, { ledge: FLOOR, dx: below.x > 600 ? 60 : 1100, rest: 'stand' }));
    assert.ok(await live.until(() => !top.anchor && below.moving && below.y - top.y > 5 * top.s && Math.abs(top.x - below.x) < 8 * top.s), 'it rides');
    await live.step(10);
    live.runtime.removeDesign('mine');
    await live.step(3);
    await gone('mine', me, rider ? below : top);
  });
}

test('with a Show me of two, removing either ends it and frees the other', async () => {
  for (const asker of ['bit', 'mine']) {
    const { bit } = await stage(['bit']), me = await add(made());
    const playing = [];
    live.runtime.on('showMe', e => playing.push(e.playing));
    const over = live.runtime.showMe.run(asker, 'fight.duel', { with: asker === 'bit' ? 'mine' : 'bit' });
    await live.step(100);
    assert.deepEqual(playing, [true]);
    live.runtime.removeDesign('mine');
    await live.step(3);
    assert.deepEqual(playing, [true, false]);
    assert.equal(await over, true);
    await gone('mine', me, bit);
    await live.stop(); live = null;
  }
});

test('removing one that only visits for a Show me', async () => {
  const { bit } = await stage(['bit']), me = await add(made(), false);
  live.runtime.showMe.run('bit', 'fight.duel', { with: 'mine' });
  await live.step(60);
  assert.ok(live.cast.includes(me) && !live.runtime.getOptions().companions.includes('mine'), 'it visits');
  live.runtime.removeDesign('mine');
  assert.deepEqual(live.changes.slice(-2), [{ type: 'visit', id: 'mine', on: false }, { type: 'designs', id: 'mine', how: 'removed' }]);
  await gone('mine', me, bit);
});

test('one removed can be added again, and finds its look', async () => {
  await stage(['bit']);
  await add(made());
  live.runtime.setCompanion('mine', { outfit: { head: 'party' }, skin: 'gold', activity: 'calm' });
  const before = live.runtime.getCompanion('mine');
  live.runtime.removeDesign('mine');
  await live.step(5);
  const me = await add(made());
  assert.deepEqual(live.runtime.getCompanion('mine'), before);
  await goesOn(me);
});

test('one replaced on screen changes there, with its look, its place and its turn', async () => {
  const { bit, clippy } = await stage(['bit']), old = await add(made());
  live.runtime.setCompanion('mine', { outfit: { head: 'party' }, activity: 'calm', does: { nap: false } });
  await add({ ...design('clippy'), id: 'last' });
  await live.step(20);
  assert.ok(live.painted(INK));
  const settings = live.runtime.getCompanion('mine'), { x, y } = old;
  live.changes.length = 0;
  assert.equal(await replace('mine', made('other', '#AB1234', { name: 'New' })), true);
  const me = live.all.mine;
  assert.notEqual(me, old);
  assert.deepEqual(live.changes, [{ type: 'designs', id: 'mine', how: 'replaced' }]);
  assert.deepEqual(ids(), ['bit', 'mine', 'last']);
  assert.deepEqual(savedList(), ['bit', 'mine', 'last']);
  assert.ok(Math.abs(me.x - x) < 2 && Math.abs(me.y - y) < 2, 'where it was');
  assert.equal(me.design.id, 'mine');
  assert.ok(live.painted('#AB1234') && !live.painted(INK), 'the new drawing shows');
  assert.deepEqual(live.runtime.getCompanion('mine'), settings);
  assert.equal(live.runtime.catalog().find(c => c.id === 'mine').name, 'New');
  assert.equal(designFor('mine')(), me.design);
  await goesOn(me); await goesOn(live.all.bit);
  assert.deepEqual(live.errors, []);
});

const HIGH = [{ id: 'shelf', kind: 'window', x1: 200, x2: 900, y: 400, ownerId: 'w' }];
for (const [what, begin, ready] of [
  ['walking', walks, me => me.moving],
  ['falling', me => { me.anchor = null; me.y = 300; live.runtime.commands.run(me, async g => { me.y = 300; await wait(9000, g); }, { snap: false }); }, me => me.y === 300 && !me.idle],
  ['held', () => { live.runtime.commands.hold('mine', { x: 300, y: 200 }); }, me => me.held],
  ['asleep', () => { live.runtime.showMe.run('mine', 'nap'); }, me => me.sleeping],
  ['in a duel', me => live.runtime.commands.startDuel(me, live.all.bit), () => fights.duelOn()],
]) {
  test(`replaced while ${what}`, async () => {
    const { bit } = await stage(['bit'], {}, { surfaces: HIGH }), old = await add(made());
    begin(old);
    assert.ok(await live.until(() => ready(old)), `it is ${what}`);
    await live.step(4);
    const { x } = old;
    assert.equal(await replace('mine', made('mine', '#AB1234')), true);
    const me = live.all.mine;
    assert.ok(Math.abs(me.x - x) < 40, 'about where it was');
    await goesOn(me); await goesOn(bit);
    assert.ok(live.painted('#AB1234') && !live.painted(INK));
    assert.ok(![...props].some(p => p.owner === old));
    assert.deepEqual(live.errors, []);
  });
}

test('one off the screen is replaced there', async () => {
  await stage(['bit']);
  await add(made(), false);
  assert.equal(await replace('mine', made('mine', '#AB1234')), true);
  assert.deepEqual(ids(), ['bit']);
  live.runtime.setOnScreen('mine', true);
  await live.step(30);
  assert.ok(live.painted('#AB1234'));
});

test('a replacement that cannot be loaded leaves everything as it was', async () => {
  const { bit } = await stage(['bit']), me = await add(made());
  live.runtime.setCompanion('mine', { outfit: { head: 'party' } });
  await live.step(5);
  const look = live.runtime.getCompanion('mine'), { x, y, gen, anchor } = me, listed = live.runtime.catalog();
  live.changes.length = 0;
  for (const [bad, why] of [[lost('mine'), /nosuchmove/], [empty('mine'), /./], [null, /No design to replace mine/]]) {
    await assert.rejects(replace('mine', bad), why);
    assert.equal(live.all.mine, me);
    assert.equal(designFor('mine')(), me.design);
    assert.deepEqual({ x: me.x, y: me.y, gen: me.gen, anchor: me.anchor }, { x, y, gen, anchor }, 'it never stopped');
    assert.deepEqual(live.runtime.getCompanion('mine'), look);
    assert.deepEqual(live.runtime.catalog(), listed);
  }
  await assert.rejects(replace('nobody', made('nobody')), /Unknown companion: nobody/);
  assert.deepEqual(live.changes, []);
  assert.deepEqual(ids(), ['bit', 'mine']);
  await goesOn(me); await goesOn(bit);
  assert.ok(live.painted(INK));
});

test('the latest call for one wins', async () => {
  await stage(['bit']);
  await add(made());
  const { runtime } = live;
  const first = runtime.replaceDesign('mine', made('mine', '#AB1234')), second = runtime.replaceDesign('mine', made('mine', '#1234AB'));
  await live.step(4);
  assert.deepEqual([await first, await second], [false, true]);
  assert.ok(live.painted('#1234AB') && !live.painted('#AB1234'));
  const late = runtime.replaceDesign('mine', made()), adding = runtime.addDesign(made('other'));
  runtime.removeDesign('mine'); runtime.removeDesign('other');
  await live.step(4);
  assert.deepEqual([await late, await adding], [false, false]);
  assert.deepEqual(runtime.getCompanions(), ['bit']);
  assert.deepEqual(heard('designs').map(c => c.how), ['added', 'replaced', 'removed']);
});

test('three failures keep it off until it is replaced', async () => {
  const { bit } = await stage(['bit']), bad = await add(made());
  const { runtime } = live;
  for (let i = 0; i < 3; i++) {
    runtime.setOnScreen('mine', true);
    runtime.commands.run(bad, async () => { throw new Error('broken'); });
    await live.step(4);
  }
  runtime.setOnScreen('mine', true);
  assert.deepEqual(ids(), ['bit']);
  assert.equal(await runtime.showMe.run('mine', 'nap'), false);
  assert.equal(await Promise.race([runtime.showMe.run('bit', 'fight.duel', { with: 'mine' }), live.step(10).then(() => 'plays')]), false);
  await assert.rejects(replace('mine', lost('mine')));
  runtime.setOnScreen('mine', true);
  assert.deepEqual(ids(), ['bit'], 'a replacement that failed does not let it in');
  assert.equal(await replace('mine', made('mine', '#AB1234')), true);
  assert.deepEqual(ids(), ['bit'], 'it stays off until it is put on');
  assert.deepEqual(savedList(), ['bit', 'mine'], 'and in the saved list all along');
  live.errors.length = 0;
  runtime.setOnScreen('mine', true);
  await live.step(60);
  await goesOn(live.all.mine); await goesOn(bit);
  runtime.commands.run(live.all.mine, async () => { throw new Error('broken'); });
  await live.step(4);
  runtime.setOnScreen('mine', true);
  assert.deepEqual(ids(), ['bit', 'mine'], 'and the count is back at none');
});

test('one that failed leaves the saved list when it is removed', async () => {
  const { bit } = await stage(['bit']), bad = await add(made());
  live.runtime.commands.run(bad, async () => { throw new Error('broken'); });
  await live.step(4);
  assert.deepEqual([ids(), savedList()], [['bit'], ['bit', 'mine']]);
  live.runtime.removeDesign('mine');
  assert.deepEqual(savedList(), ['bit']);
  await goesOn(bit);
});

test('one removed while the host still loads it does not come back', async () => {
  live = await onDemand(['bit'], ['bit', 'duck'], ['bit', 'duck'], ['duck']);
  live.runtime.removeDesign('duck');
  live.arrive('duck');
  await live.step(5);
  assert.deepEqual(ids(), ['bit']);
  assert.deepEqual(Object.keys(live.all), ['bit']);
  assert.equal(designFor('duck')(), null);
  assert.deepEqual(savedList(), ['bit']);
  assert.deepEqual(live.failed(), []);
  assert.deepEqual(live.errors, []);
});

test('one from the saved list that is added after the start keeps its place', async () => {
  live = await startLive({ designs: designs(['bit', 'clippy']), saved: list(['bit', 'mine', 'clippy']), options: calm });
  await add(made(), false);
  live.runtime.setOnScreen('clippy', false);
  assert.deepEqual(savedList(), ['bit', 'mine'], 'added, it is still in the list');
  live.runtime.setOnScreen('mine', true);
  assert.deepEqual(savedList(), ['bit', 'mine']);
  live.runtime.removeDesign('mine');
  assert.deepEqual(savedList(), ['bit']);
});

test('one the host leaves out by its own choice leaves the saved list when it is removed, alone', async () => {
  live = await startLive({ designs: designs(['bit', 'duck', 'clippy']), saved: list(['bit', 'duck', 'clippy']), options: { companions: ['bit'], ...calm } });
  live.runtime.removeDesign('duck');
  assert.deepEqual(savedList(), ['bit', 'clippy']);
  assert.deepEqual(ids(), ['bit']);
});

test('removing one that is on screen takes only it out of the saved list, also where the host shows fewer', async () => {
  live = await startLive({ designs: designs(['bit', 'duck', 'clippy']), saved: list(['bit', 'duck', 'clippy']), options: { companions: ['bit', 'duck'], ...calm } });
  live.runtime.removeDesign('duck');
  assert.deepEqual(savedList(), ['bit', 'clippy']);
  assert.deepEqual(ids(), ['bit']);
  assert.deepEqual(live.changes, [{ type: 'onScreen', id: 'duck', on: false }, { type: 'designs', id: 'duck', how: 'removed' }]);
});

test('one that is only in the saved list can be removed from it', async () => {
  live = await startLive({ designs: { bit: design('bit'), lost: lost('lost') }, saved: list(['bit', 'lost']), options: calm });
  live.runtime.removeDesign('lost');
  assert.deepEqual(savedList(), ['bit']);
  assert.throws(() => live.runtime.removeDesign('lost'), /Unknown companion/);
  assert.equal(await live.runtime.addDesign({ ...made('lost') }), true);
});
