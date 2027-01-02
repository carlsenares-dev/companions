// Moves that are several things under one name (engine/abilities/another.js): asked for twice with the very same chance, each of
// them shows two different ones, and one that can be only one thing where it is shows that one:   node --test tools/another.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs } from './lib/live.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { testDesign } from './skin/test-design.mjs';
import { another } from '../engine/abilities/another.js';

designs['skin-gardener'] = testDesign('gardener');
const SKIN = 'skin-gardener', WIDE = { id: 'window', kind: 'edge', x1: 100, x2: 1500, y: 500 };
const { ability, loadAbilities } = await import('../engine/abilities.js');
await loadAbilities([designs[SKIN]]);

// ---------- the choice itself ----------
const withChance = (numbers, does) => { const real = Math.random; let asked = 0; Math.random = () => numbers[asked++ % numbers.length]; try { return [does(), asked]; } finally { Math.random = real; } };

test('never the last one, each companion and each move for itself', () => {
  const a = {}, b = {}, forms = ['log', 'ducks', 'boat'];
  for (let k = 0, last = null; k < 300; k++) { const now = another(a, 'log', forms); assert.ok(forms.includes(now) && now !== last); last = now; }
  for (const r of [0.1, 0.5, 0.9]) {
    const [first] = withChance([r], () => another({}, 'log', forms));
    another(a, 'log', [first]);
    assert.equal(withChance([r], () => another(b, `log ${r}`, forms))[0], first);
    assert.equal(withChance([r], () => another(a, 'boat', forms))[0], withChance([r], () => another({}, 'boat', forms))[0]);
    assert.notEqual(withChance([r], () => another(a, 'log', forms))[0], first);
  }
});

test('the first one is as likely as its odds say, for one number of chance', () => {
  for (let r = 0.0005; r < 1; r += 0.001) {
    const of = forms => withChance([r], () => another({}, 'x', forms));
    assert.deepEqual(of({ sons: 0.35, wind: 0.65 }), [r < 0.35 ? 'sons' : 'wind', 1]);
    assert.deepEqual(of(['a', 'b', 'c']), ['abc'[Math.floor(r * 3)], 1]);
  }
});

test('one that can\'t be shown is left out: another one, else the last one again, else none', () => {
  const me = {}, asked = [], can = (...those) => form => { asked.push(form); return those.includes(form); };
  assert.equal(another(me, 'x', ['a', 'b'], can('a')), 'a');
  assert.equal(another(me, 'x', ['a', 'b'], can('a')), 'a');
  assert.equal(another(me, 'x', ['a', 'b'], can('a', 'b')), 'b');
  assert.equal(another(me, 'x', ['a', 'b'], can()), null);
  assert.equal(another(me, 'x', ['a', 'b'], can('a', 'b')), 'a', 'none shown, none remembered');
  asked.length = 0;
  another(me, 'x', ['a', 'b'], can('a', 'b'));
  assert.deepEqual(asked, ['b'], 'only the one it takes is asked about');
});

test('with odds of 0 only when none of the others can be, in their order, and without chance', () => {
  const me = {}, forms = { guests: 1, kittens: 0, sistrum: 0 }, next = can => withChance([0.5], () => another(me, 'x', forms, can));
  assert.deepEqual([next(), next(), next()], [['guests', 0], ['kittens', 0], ['guests', 0]]);
  const alone = form => form !== 'guests';
  assert.deepEqual([next(alone), next(alone), next(alone)], [['kittens', 0], ['sistrum', 0], ['kittens', 0]]);
});

// ---------- the moves ----------
// tells(see): gets what there is in each frame, and answers what it was once it's over.
const kinds = of => { const seen = new Set(); return { look: (me, props) => { for (const p of props) seen.add(p.kind); }, is: () => of(seen) }; };
const first = of => { let it = null; return { look: (me, props) => { it ??= of(me, props) ?? null; }, is: () => it }; };
const prop = (props, kind, ok = () => true) => props.find(p => p.kind === kind && ok(p));
const LETTERS = ['question', 'heart', 'zed', 'bang'];
const MOVES = [
  ['ares', 'descend', () => kinds(s => (s.has('sons') ? 'his sons' : s.has('whirl') && 'the wind'))],
  ['hades', 'soulfall', () => kinds(s => (s.has('smokeCloud') ? 'smoke' : s.has('fireRing') && 'souls'))],
  ['nessie', 'justalog', () => first((me, props) => prop(props, 'loch')?.things.find(t => ['log', 'ducks', 'boat'].includes(t.item))?.item)],
  ['anansi', 'storybox', () => first((me, props) => { const art = prop(props, 'storybox')?.shown?.art; return art && JSON.stringify(art); })],
  ['glyph', 'moodletters', () => { const seen = []; return { look: me => { const v = me.pose.variant; if (v && seen.at(-1) !== v) seen.push(v); }, is: () => seen.slice(0, 2).join(' then ') }; }],
  [SKIN, 'playerlikeness', () => first((me, props) => { const fig = prop(props, 'likeness', p => p.head && (p.head.rot || p.head.dx)); return fig && (fig.head.rot ? 'upside down' : 'crooked'); })],
  [SKIN, 'playerbows', () => { let most = 0, sword = false; return { look: (me, props) => { if (prop(props, 'weapon')) { sword = true; if (typeof me.pose.armR === 'number') most = Math.max(most, me.pose.armR); } }, is: () => (!sword ? 'crouches' : most > 1.5 ? 'cuts the air' : 'holds it up') }; }],
  [SKIN, 'nap', () => kinds(s => (s.has('cushionfort') ? 'its fort' : s.has('playerbed') && 'its bed'))],
  ['gingerbread', 'nap', () => kinds(s => (s.has('bakingTray') ? 'on the tray' : s.has('cookieJar') && 'in the jar'))],
  ['mine', 'fiftyfifty', () => kinds(s => s.has('tilerow') && (s.has('kaboom') ? 'badly' : 'well'))],
  ['baby-dragon', 'firesneeze', () => kinds(s => (s.has('firepuff') ? 'a flame' : s.has('smokering') && 'a ring of smoke'))],
  ['red-panda', 'standtall', () => kinds(s => s.has('armsUp') && (s.has('mapleLeaf') ? 'a leaf' : 'its tail'))],
  ['bastet', 'catcourt', () => kinds(s => s.has('sistrum') && (s.has('kitten') ? 'her kittens' : 'the sistrum'))],
  ['elf', 'workshop', () => first((me, props) => { const toy = prop(props, 'madeToy'); return toy && (toy.toy === 'soldier' ? 'winds up a soldier' : 'wraps a present'); })],
  ['aphrodite', 'sweethearts', () => kinds(s => (s.has('eros') ? 'Eros shoots first' : 'a rose')), ['ares']],
];

// Plays `key` so often, the chance each time as at the start (seed), and says what it was each time. its: how it's asked for, if not with Show me.
let start = 100000;
async function shows(id, key, tells, { times = 3, seed = 'a', friends = [], x = 800, its = null, ...screen } = {}) {
  const w = await live([id, ...friends], { surfaces: [WIDE], seed, start: start += 1e6, ...screen }), me = w.me(id), seen = [];
  try {
    await w.until(() => w.runtime.inspect.cast.every(o => o.idle));
    for (let k = 0; k < times; k++) {
      w.place(id, 'window', x);
      for (const [i, friend] of friends.entries()) w.place(friend, 'window', x + 200 * (i + 1));
      await w.play(200);
      const look = tells();
      let done = null;
      Math.random = randomFrom(seedOf(seed));
      if (its) w.runtime.commands.run(me, async g => { await its(g); done = { played: true }; }); else w.runtime.showMe.play(id, key).then(answer => { done = answer; });
      await w.frame();
      await w.until(() => { look.look(me, [...w.runtime.inspect.props]); return done; }, 90000);
      assert.ok(done.played, `${id} ${key}: ${done.reason}`);
      seen.push(look.is());
      await w.until(() => w.runtime.inspect.cast.every(o => o.idle), 40000);
      await w.play(3000);
      assert.deepEqual(w.errors, [], `${id} ${key}`);
    }
  } finally { await w.close(); }
  return seen;
}
const differ = (seen, what) => { for (const [k, it] of seen.entries()) { assert.ok(it, `${what}: nothing seen, ${JSON.stringify(seen)}`); if (k) assert.notEqual(it, seen[k - 1], `${what}: ${JSON.stringify(seen)}`); } };

for (const [id, key, tells, friends] of MOVES) test(`${id}, ${key}: another one each time`, async () => {
  for (const seed of ['a', 'b']) differ(await shows(id, key, tells, { seed, friends }), `${id} ${key} ${seed}`);
});

test('Nessie plays log for the pointer too: another one than she was last', async () => {
  const [, , tells] = MOVES.find(([id]) => id === 'nessie');
  differ(await shows('nessie', 'pointer', tells), 'nessie, for the pointer');
});

test('Bastet, with a cat there: it comes, and asked again her kittens do', async () => {
  const tells = () => kinds(s => s.has('sistrum') && (s.has('kitten') ? 'her kittens' : 'a guest'));
  assert.deepEqual(await shows('bastet', 'catcourt', tells, { friends: ['cat'] }), ['a guest', 'her kittens', 'a guest']);
});

// Left to himself he does one of them (asked for, he does both), as long as the pointer is still.
const works = () => kinds(s => (s.has('sweeping') ? 'sweeps' : s.has('nail') && 'hammers')), byItself = g => { g.me.idle = true; return ability('unseenwork').idle(g); };
test('Heinzel left to himself: he sweeps, then he hammers', async () => {
  for (const seed of ['a', 'b', 'c']) differ(await shows('heinzel', 'unseenwork', works, { seed, its: byItself }), `heinzel ${seed}`);
});

test('where there is room for one of them only, that one every time', async () => {
  const narrow = wide => ({ surfaces: [{ ...WIDE, x1: 800 - wide / 2, x2: 800 + wide / 2 }] });
  assert.deepEqual(await shows('heinzel', 'unseenwork', works, { its: byItself, ...narrow(200) }), ['hammers', 'hammers', 'hammers']);
  const [, , toys] = MOVES.find(([id]) => id === 'elf');
  assert.deepEqual(await shows('elf', 'workshop', toys, narrow(300)), Array(3).fill('wraps a present'));
});
