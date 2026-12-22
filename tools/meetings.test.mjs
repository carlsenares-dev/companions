// What happens to a meeting when one of its companions gets something else to do in the middle of it (hooks.playWith in
// runtime/index.js): two are over together, a crowd goes on without a friend, and whoever is left up in the air
// comes down.
// The meetings here are made up ones, put in the place of a companion's own thing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, trial } from './soak/interrupt.mjs';

const E = await open();
await E.loadAbilities(E.designs);
const { wait, tick, isCurrent } = await import('../engine/core.js');
const { hooks } = await import('../engine/acts.js');
const { clockNow } = await import('../engine/clock.js');
const { asOne } = await import('../engine/abilities/company.js');
const [asker, key] = E.ids.map(id => [id, E.catalog.ownIdle(E.designs[id]).find(k => E.ability(k)?.idle && !E.ability(k).partners)]).find(([, k]) => k);
const LONG = 6000, CUT = 1000;           // ms the meeting would take, and after how long somebody leaves it

// Plays `script` with these friends and takes somebody away: `kind` 'clicked' the asker, 'friend' or 'friendclicked' a friend. Gives what
// trial() says and how long each part went on after the meeting began (ms).
async function meeting(script, { kind, friends = ['duck'], bystanders = [], options }) {
  const move = E.ability(key), was = move.idle, ends = {};
  let began = 0;
  const part = async (who, job) => { try { await job(); } finally { ends[who] = clockNow() - began; } };
  move.idle = async g => {
    began = clockNow();
    assert.ok(hooks.playWith(g.me, E.companion.cast.filter(o => friends.includes(o.design.id)), tokens => script(tokens, part), options), 'they get together');
  };
  try { return { ...await trial(E, asker, key, { kind, when: 1, length: CUT, company: [...friends, ...bystanders], seed: 1 }), ends }; } finally { move.idle = was; }
}
const clean = got => assert.deepEqual([got.tested, got.left, got.errors], [true, [], []], JSON.stringify(got));
const soon = (ms, what) => assert.ok(ms >= CUT - 100 && ms < CUT + 1200, `${what} is over at ${ms} ms`);       // (picking one up takes a moment)
const whole = (ms, what) => assert.ok(ms >= LONG, `${what} is over at ${ms} ms`);

test('two are over together, whoever leaves and whoever the script waits for', async () => {
  for (const kind of ['clicked', 'friend']) for (const waits of [0, 1]) {
    const got = await meeting((tokens, part) => part('it', () => wait(LONG, tokens[waits])), { kind });
    clean(got);
    soon(got.ends.it, `${kind}, waiting for ${waits ? 'the friend' : 'the asker'}`);
  }
});

test('one that goes on alone does, and takes its friend\'s part along when it leaves itself', async () => {
  const play = ([g, friend], part) => Promise.all([part('its own', () => wait(LONG, g)), part('the friend\'s', () => wait(LONG, friend)).catch(e => { if (isCurrent(friend)) throw e; })]);
  const left = await meeting(play, { kind: 'friend', options: { alone: true } });
  clean(left);
  whole(left.ends['its own'], 'its own part'); soon(left.ends['the friend\'s'], 'the friend\'s part');
  // (Also while the script waits for the friend only.)
  const gone = await meeting(([, friend], part) => part('the friend\'s', () => wait(LONG, friend)), { kind: 'clicked', options: { alone: true } });
  clean(gone);
  soon(gone.ends['the friend\'s'], 'the friend\'s part');
});

test('a crowd goes on without a friend that leaves, and is over for all when the one that asked leaves', async () => {
  const friends = ['duck', 'clawd'], each = (tokens, part) => Promise.all(tokens.map((g, i) => part(i, () => wait(LONG, g)).catch(e => { if (isCurrent(g)) throw e; })));
  const without = await meeting(each, { kind: 'friendclicked', friends });
  clean(without);
  whole(without.ends[0], 'the asker\'s part');
  const [first, second] = [without.ends[1], without.ends[2]].sort((a, b) => a - b);
  soon(first, 'the part of the one that left'); whole(second, 'the other friend\'s part');
  // (Also while the script waits for the friends only.)
  const over = await meeting(([, ...gs], part) => Promise.allSettled(gs.map((g, i) => part(i, () => wait(LONG, g)))), { kind: 'clicked', friends });
  clean(over);
  for (const i of [0, 1]) soon(over.ends[i], `friend ${i}'s part`);
});

test('a script that needs all of a crowd is over for all when any of them leaves', async () => {
  for (const kind of ['clicked', 'friendclicked']) {
    const got = await meeting((tokens, part) => asOne(gs => Promise.allSettled(gs.map((g, i) => part(i, () => wait(LONG, g)))))(tokens), { kind, friends: ['duck', 'clawd'] });
    clean(got);
    for (const i of [0, 1, 2]) soon(got.ends[i], `${kind}: part ${i}`);
  }
});

test('one that is up in the air when the other leaves falls down, it isn\'t put on the ground at once', async () => {
  const heights = [];
  const watch = me => { const eye = { kind: 'eye', owner: null, draw() { heights.push(me.y); } }; E.props.add(eye); return eye; };
  let eye = null;
  const got = await meeting(async ([g, friend]) => {
    const F = friend.me, ground = F.y;
    eye = watch(F);
    F.anchor = null; F.moving = true; F.dest = null;             // (lifted up, as on somebody's head)
    for (let k = 1; k <= 20; k++) { await tick(g); F.y = ground - 10 * k; }
    await wait(LONG, g);
  }, { kind: 'clicked' });
  E.props.delete(eye);
  assert.equal(got.tested, true);
  assert.deepEqual([got.left.filter(f => !f.includes('eye')), got.errors], [[], []]);
  const top = Math.min(...heights), down = heights.slice(heights.lastIndexOf(top)), steps = down.slice(1).map((y, i) => y - down[i]);
  assert.equal(Math.round(heights[0] - top), 200, 'it was lifted');
  assert.equal(Math.round(down.at(-1)), Math.round(heights[0]), 'it is down again');
  assert.ok(Math.max(...steps) < 60, `it fell ${Math.max(...steps)} in one frame`);
});

test('others who need room don\'t send anyone away who is in a meeting, only who just stands there', async () => {
  const sent = {};
  const got = await meeting(async ([g, friend]) => {
    const F = friend.me, C = E.companion.cast.find(o => o.design.id === 'clawd'), before = [F.gen, C.gen];
    hooks.makeRoom([{ x: F.x, y: F.y }, { x: C.x, y: C.y }]);
    await wait(300, g);
    Object.assign(sent, { friend: F.gen !== before[0], bystander: C.gen !== before[1] });
    await wait(LONG, g);
  }, { kind: 'clicked', bystanders: ['clawd'] });
  assert.deepEqual([got.left, got.errors], [[], []]);
  assert.deepEqual(sent, { friend: false, bystander: true });
});
