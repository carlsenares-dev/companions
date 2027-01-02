// Who wins a duel (engine/who-wins.js), and who begins one with whom (engine/duel.js): the chances, and then the rule in whole fights as the runtime starts them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// (One step of whoever starts fights by itself, while nobody has a life of its own.)
registerHooks({ load(url, context, next) {
  const result = next(url, context);
  if (!url.endsWith('/runtime/index.js')) return result;
  return { ...result, source: result.source.toString().replace('inspect: { all, cast,', '$&\n    step(now) { alive = true; try { direct(now); } finally { alive = false; } },') };
} });
const { live, designs, ids } = await import('./lib/live.mjs');
const { rollFor } = await import('./lib/rolls.mjs');
const { ODDS, atTheBow, becomes, godsOf, isStrong } = await import('../engine/who-wins.js');
const { duelOn, mayBegin } = await import('../engine/duel.js');
const { godScore } = await import('../engine/fights.js');
const { screenMode } = await import('../engine/modes.js');
const { props } = await import('../engine/stage.js');

const GODS = ids.filter(id => designs[id].fight?.god), OTHERS = ids.filter(id => !designs[id].fight?.god && !designs[id].fight?.godmode);
const as = id => ({ design: designs[id] }), zeus = as('zeus'), bit = as('bit');
const near = (is, wanted, by, what) => assert.ok(Math.abs(is - wanted) <= by, `${what}: ${is.toFixed(3)}, not ${wanted}`);

// ---------- at the bow ----------
test('each thing has the chance it should have, and none of them goes with another', () => {
  const N = 40000, rolls = Array.from({ length: N }, (_, i) => (i + 0.5) / N);
  for (const [wins, help] of [[0, 0], [1, 0.15], [2, 0.35], [3, 0.6], [4, 0.85], [5, 0.85], [99, 0.85]]) {
    const all = rolls.map(roll => atTheBow([zeus, bit], [roll, 0.3], { wins })), share = f => all.filter(f).length / N;
    near(share(f => f.help), help, 0.01, `help after ${wins}`);
    near(share(f => f.big), 0.5, 0.01, 'the big attack');
    near(share(f => f.together), 1 / 3, 0.01, 'two gods');
    near(share(f => f.pair), 0.5, 0.01, 'the attack of two');
    for (const [a, b] of [['help', 'big'], ['help', 'together'], ['big', 'together'], ['pair', 'help'], ['pair', 'big']]) near(share(f => f[a] && f[b]), share(f => f[a]) * share(f => f[b]), 0.01, `${a} and ${b}`);
    assert.ok(all.every(f => f.god === zeus && f.winner === zeus && f.wins === wins));
  }
  // (Not twice running. And whoever stands where makes no difference: it is the god's number.)
  for (const roll of rolls.slice(0, 2000)) {
    assert.equal(atTheBow([zeus, bit], [roll, 0.3], { bigLast: ['ares', 'zeus'] }).big, false);
    assert.deepEqual(atTheBow([bit, zeus], [0.9, roll], { wins: 4, bigLast: ['ares'] }), atTheBow([zeus, bit], [roll, 0.1], { wins: 4 }));
  }
});

test('every god has a kind, and nobody else', () => { assert.deepEqual(godsOf(ids).sort(), GODS.toSorted()); });

test('what becomes of an attack of two on a god follows from who the god is', () => {
  const N = 40000, rows = { ares: [50, 5, 25, 20], athena: [50, 5, 25, 20], zeus: [50, 5, 25, 20], hermes: [50, 40, 10, 0], artemis: [50, 40, 10, 0], cupid: [50, 40, 10, 0] };
  for (const god of GODS) {
    const is = { hits: 0, dodged: 0, blocked: 0, returned: 0 }, wanted = rows[god] ?? [50, 20, 30, 0];
    let begun = 0;
    for (let i = 0; i < N; i++) { const { pair } = atTheBow([as(god), bit], [(i + 0.5) / N, 0.3]); if (pair) { begun++; is[pair]++; } }
    Object.values(is).forEach((n, k) => near(n / begun, wanted[k] / 100, 0.015, `${god}, ${Object.keys(is)[k]}`));
    assert.deepEqual([becomes('pair', god, 0), becomes('pair', god, 0.4999), becomes('pair', god, 0.9999)], ['hits', 'hits', wanted[3] ? 'returned' : 'blocked']);
  }
});

test('two gods are even, one of them and Clawd too, and so is everybody else as long as the chance of the strong ones is a half', () => {
  const clawd = as('clawd'), medusa = as('medusa'), skin = { design: { id: 'skin', plan: 'player' } };
  for (const two of [[zeus, as('ares')], [zeus, clawd], [clawd, zeus], [bit, as('duck')], [medusa, skin]]) assert.equal(atTheBow(two, [0.2, 0.7]), null);
  assert.deepEqual(['clawd', 'medusa', 'cthulhu'].filter(id => !isStrong(as(id))), []);
  assert.deepEqual(ids.filter(id => isStrong(as(id))).sort(), ['clawd', 'cthulhu', 'medusa']);
  assert.equal(ODDS.strong, 0.5);
  assert.equal(atTheBow([clawd, bit], [0.2, 0.7]), null);
  // (Against a god the rule about gods goes first.)
  for (const strong of [medusa, skin]) assert.equal(atTheBow([strong, zeus], [0.2, 0.7]).winner, zeus);
  ODDS.strong = 0.75;
  try {
    const N = 20000;
    for (const strong of [clawd, medusa, as('cthulhu'), skin]) for (const two of [[strong, bit], [bit, strong]]) {
      let won = 0;
      for (let i = 0; i < N; i++) won += atTheBow(two, [(i + 0.5) / N, 0.5]).winner === strong;
      near(won / N, 0.75, 0.01, two.map(me => me.design.id).join(' against '));
    }
    assert.equal(atTheBow([medusa, skin], [0.2, 0.7]), null, 'two of them are even');
  } finally { ODDS.strong = 0.5; }
});

test('what somebody asked for takes the place of what would be drawn', () => {
  for (let i = 0; i < 50; i++) {
    const { help, big, together } = atTheBow([zeus, bit], [i / 50, 0.5], { wins: 0, bigLast: ['zeus'], plan: { help: true, big: true } });
    assert.deepEqual([help, big], [true, true]);
    assert.equal(together, atTheBow([zeus, bit], [i / 50, 0.5]).together);
  }
});

// ---------- what is kept of it ----------
test('whose last win was by the big attack is known again, whatever else stands there', () => {
  for (const junk of [Array(41).fill('junk').join(' '), 'zeus '.repeat(60), '[corrupt]', ' ', 'constructor ares Zeus', 'x'.repeat(5000)]) {
    const kept = new Map([['gods.wins', '7'], ['gods.big', junk]]), store = { get: key => kept.get(key) ?? null, set: (key, value) => kept.set(key, value) };
    const others = junk.includes('ares') ? ['ares'] : [];
    godScore(store).onGodResult(true, false, 'zeus');
    assert.deepEqual(godScore(store).bigLast, others, junk.slice(0, 30));
    godScore(store).onGodResult(true, true, 'zeus');
    const { wins, bigLast } = godScore(store);
    assert.deepEqual([wins, bigLast.toSorted(), kept.get('gods.big').split(' ').sort()], [9, [...others, 'zeus'], [...others, 'zeus']], junk.slice(0, 30));
    for (let i = 0; i < 50; i++) assert.equal(atTheBow([zeus, bit], [i / 50, 0.5], { wins, bigLast }).big, false, 'not twice running');
  }
});

test('the count over many fights takes only a blow that has won it for one that was seen', async t => {
  const folder = await mkdtemp(path.join(tmpdir(), 'who-wins-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const plan = { big: false, help: false, pair: null, together: false }, one = { a: 'zeus', b: 'duck', seed: 1, wins: 0, plan, planned: 'zeus', big: null, came: null, hit: false, rescue: false, ms: 1, errors: [] };
  const all = [{ winner: 'zeus', end: 'ko', after: '1' }, { winner: null, end: 'off', after: '0' }, { winner: null, end: 'peace', after: '0' }];
  await writeFile(path.join(folder, 'some.log'), all.map(r => `@rule ${JSON.stringify({ ...one, ...r })}`).join('\n'));
  const told = execFileSync(process.execPath, [fileURLToPath(new URL('fights/rule.mjs', import.meta.url)), '--tell', path.join(folder, 'some.log')], { encoding: 'utf8' });
  assert.match(told, /a blow, with nobody to help: settled in 100\.0 % \(3 of 3\), seen in 33\.3 % \(1 of 3\)/);
});

// ---------- who begins one with whom ----------
const NEVER = [['aphrodite', 'ares'], ['apollo', 'artemis'], ['aphrodite', 'cupid']];
test('three pairs never begin one, whichever of them it is asked of', () => {
  const found = [];
  for (const a of ids) for (const b of ids) {
    assert.equal(mayBegin(as(a), as(b)), mayBegin(as(b), as(a)));
    if (a < b && !mayBegin(as(a), as(b))) found.push([a, b]);
  }
  assert.deepEqual(found.sort(), NEVER.toSorted());
  assert.equal(mayBegin(zeus, zeus), false);
});

// Every kind of fight is due again and again: which pairs began one, and who turned evil.
async function begun(cast, { mode = null, times = 12 } = {}) {
  const w = await live(cast, { surfaces: [], ...(mode && { options: { mode } }) }), pairs = new Set(), evil = new Set();
  try {
    await w.until(() => w.runtime.inspect.cast.every(me => me.idle), 3000);
    if (mode) screenMode.events.opening = null;
    const { clocks, step, all } = w.runtime.inspect;
    for (const id of cast) all[id].does = { ...all[id].does, 'fight.duel': true, 'fight.evil': true };
    for (let k = 0; k < times; k++) {
      cast.forEach((id, i) => w.place(id, 'floor', 300 + i * 380));
      await w.play(100);
      const kind = ['duel', 'evil'][k % 2];
      if (mode) for (const timer of clocks) timer.elapsed = timer.kind === kind ? timer.interval : 0;
      else Object.assign(clocks, { fight: 0, evil: 0, fightDue: 6e5, evilDue: 6e5 }, kind === 'duel' ? { fight: 1e9 } : { evil: 1e9 });
      w.pass(16); step(w.now);
      for (let i = 0; i < 150 && !duelOn() && !cast.some(id => all[id].evil); i++) await w.frame();
      for (const id of cast) if (all[id].evil) evil.add(id);
      if (duelOn()) pairs.add(duelOn().fighters.map(me => me.design.id).sort().join(' and '));
      for (const id of cast) w.runtime.setOnScreen(id, false);
      await w.play(400);
      for (const id of cast) w.runtime.setOnScreen(id, true);
      await w.until(() => cast.every(id => all[id].idle && all[id].anchor), 8000);
    }
    assert.deepEqual(w.errors.map(String), []);
  } finally { await w.close(); }
  return { pairs: [...pairs].sort(), evil: [...evil].sort() };
}
for (const mode of [null, 'wild']) test(`whoever is never to begin one with the other doesn't, in ${mode ?? 'no'} mode, and the others do`, async () => {
  for (const two of NEVER) assert.deepEqual(await begun(two, { mode, times: 4 }), { pairs: [], evil: [] }, two.join());
  // (Of these three only Cupid and Ares have anything to settle.)
  const { pairs, evil } = await begun(['aphrodite', 'ares', 'cupid'], { mode });
  assert.deepEqual([pairs, evil.length > 0, evil.includes('aphrodite')], [['ares and cupid'], true, false]);
});

test('an evil one goes for none of those, and has not chased them either; somebody who asks for such a duel gets it', async () => {
  const ids = ['ares', 'aphrodite', 'bit'], w = await live(ids, { surfaces: [], alive: true, options: { gatherings: 'never' } });
  try {
    const [ares, aphrodite, other] = ids.map(w.me), rests = (...some) => w.until(() => some.every(me => me.idle), 20000);
    w.runtime.setOnScreen('bit', false);
    await w.until(() => !w.runtime.inspect.cast.includes(other), 8000);
    await rests(ares, aphrodite);
    const E = ares.evil = { until: Infinity, chased: new Set(), calmDown() {} };
    for (let i = 0; i < 900; i++) { await w.frame(); assert.ok(!duelOn() && !E.chased.size && E.target !== aphrodite); }
    assert.equal(ares.evil, E);
    w.runtime.setOnScreen('bit', true);
    await w.until(duelOn, 60000);
    assert.deepEqual([duelOn().fighters.includes(ares), duelOn().fighters.includes(other), [...E.chased]], [true, true, [other]]);
    w.runtime.setOnScreen('bit', false);
    await w.until(() => !duelOn(), 20000);
    ares.evil = null;
    await rests(ares, aphrodite);
    w.runtime.commands.startDuel(ares, aphrodite);
    await w.until(duelOn, 3000);
    assert.deepEqual(w.errors.map(String), []);
  } finally { await w.close(); }
});

// ---------- whole fights ----------
// Two of them, and whoever else is there, from the bow to the end. during(world, D): called on every frame of it.
async function fight(a, b, { wants = null, wins = 0, seed = 1, others = [], surfaces, on = surfaces?.[0].id ?? 'floor', friendOn = on, at = [620, 880], during = () => {}, after = () => {}, god = a, storage = new Map([['gods.wins', String(wins)]]) } = {}) {
  const all = [a, b, ...others], written = [];
  const store = { get: key => storage.get(key) ?? null, set(key, value) { written.push([key, value]); storage.set(key, value); } };
  const w = await live(all, { storage: store, seed: `${a}:${b}:${seed}`, ...(surfaces && { surfaces }), options: { gatherings: 'never' } });
  try {
    all.forEach((id, i) => w.place(id, i > 1 ? friendOn : on, at[i] ?? 180 + 1240 * (i - 2)));
    await w.play(300);
    const size = new Map(all.map(id => [id, w.me(id).s])), { random } = Math;
    if (wants) { const roll = rollFor(wants, { wins, god }); Math.random = () => roll; }
    w.runtime.commands.startDuel(w.me(a), w.me(b));
    await w.until(duelOn, 4000);
    Math.random = random;
    const D = duelOn();
    let won = null, struck = false, over = false;
    await w.until(() => {
      if (!D.result) during(w, D); else if (!over) { over = true; after(w, D); }
      struck ||= !!D.ultra?.struck.has(D.favor?.god);
      if (D.won) { won ??= D.won.winner; assert.equal(D.won.winner, won, 'once it is won it stays like that'); }
      return D.result && !duelOn() && w.runtime.inspect.cast.every(me => me.idle);
    }, 90000);
    assert.deepEqual(w.errors.map(String), [], `${a}, ${b}, ${seed}`);
    for (const me of w.runtime.inspect.cast) assert.deepEqual([!!me.anchor, me.alpha, me.s, me.rot, me.jump, !!me.tint, !!me.carrier, !!me.evil], [true, 1, size.get(me.design.id), 0, 0, false, false, false], `${me.design.id} after ${a}, ${b}, ${seed}`);
    return { D, struck, written: written.filter(([key]) => key === 'gods.wins').map(([, value]) => value), left: props.size, winner: D.result.winner?.design.id ?? null, god: D.favor?.god?.design.id ?? null };
  } finally { await w.close(); }
}

test('a god is beaten by no blow and by no time, wherever it stands; the count changes once', async () => {
  for (let k = 0; k < 26; k++) {
    const god = GODS[k % GODS.length], other = OTHERS[(k * 37 + 5) % OTHERS.length], wins = k % 6;
    // (It has next to nothing left, or the time is up at once, or neither.)
    const during = [(w, D) => { D.f.get(w.me(god)).hp = Math.min(D.f.get(w.me(god)).hp, 1); }, (w, D) => { if (D.endAt < Infinity) D.endAt = Math.min(D.endAt, w.now); }, () => {}][k % 3];
    const { D, struck, winner, written } = await fight(...(k % 2 ? [other, god] : [god, other]), { wins, seed: k, during });
    assert.equal(winner, struck ? other : god, `${god} against ${other}, ${k}`);
    assert.deepEqual(written, [struck ? '0' : String(wins + 1)]);
    assert.equal(D.f.get(D.result.loser).hp, 0, 'and the other one goes down');
  }
});

for (const big of [true, false]) test(`it ends with ${big ? 'the big attack' : 'a blow'} where that was settled, for every god`, async () => {
  const other = [];
  for (const god of GODS) {
    const { D, winner } = await fight(god, 'terminal', { wants: { big, help: false, together: false }, god });
    assert.equal(winner, god);
    if ((D.ultra?.by.design.id ?? null) !== (big ? god : null)) other.push(god);
  }
  assert.deepEqual(other, []);
});

test('the chance of the strong ones, once it is another one: whoever is to win does, and nobody else counts anything', async () => {
  ODDS.strong = 0.75;
  try {
    let strong = 0;
    for (let k = 0; k < 16; k++) {
      const one = ['clawd', 'medusa', 'cthulhu'][k % 3], other = OTHERS.filter(id => !isStrong(as(id)))[(k * 29 + 3) % (OTHERS.length - 2)];
      let wanted = null;
      const { D, winner, written } = await fight(...(k % 2 ? [other, one] : [one, other]), { seed: k, during: (w, D) => { wanted ??= D.favor.winner.design.id; } });
      assert.equal(winner, wanted, `${one} against ${other}, ${k}`);
      assert.ok(!D.help && !written.length);
      strong += winner === one;
    }
    assert.ok(strong >= 8 && strong < 16, `${strong} of 16`);
  } finally { ODDS.strong = 0.5; }
});

// Bit and Byte with the time up, each on the far side of the god from the other: what was settled about their attack, and what comes of it, from both
// sides, for every kind of god, and also with no win of the gods before it.
const timeUp = (w, D) => { if (D.endAt < Infinity) D.endAt = Math.min(D.endAt, w.now); };
for (const [god, what] of [['zeus', 'hits'], ['zeus', 'dodged'], ['zeus', 'blocked'], ['zeus', 'returned'], ['hermes', 'hits'], ['hermes', 'dodged'], ['anubis', 'hits'], ['anubis', 'blocked']]) {
  test(`the attack of Bit and Byte on ${god}: ${what}`, async () => {
    for (const first of [true, false]) for (const wins of [0, 4]) {
      const one = first ? 'bit' : 'byte', friend = first ? 'byte' : 'bit', hits = what === 'hits';
      let began = false;
      const { D, winner, struck, written } = await fight(...(first ? [one, god] : [god, one]), { wants: { pair: what, big: false }, god, wins, others: [friend], at: [740, 930, first ? 1360 : 310],
        during(w, D) { timeUp(w, D); began ||= !!D.ultra?.friend; } });
      assert.deepEqual([winner, struck, began, !!D.help], [hits ? one : god, hits, hits, hits], `${first}, ${wins}`);
      assert.deepEqual(written, [hits ? '0' : String(wins + 1)]);
      assert.ok(D.f.get(D.result.loser).hp === 0 && D.f.get(D.result.winner).hp > 0);
    }
  });
}

test('nobody has an attack of two alone: with the friend away, or asleep, the god wins', async () => {
  for (const [others, asleep] of [[[], false], [['duck'], false], [['byte'], true]]) {
    const { D, winner } = await fight('zeus', 'bit', { wants: { pair: 'hits', help: false }, others, during(w) { if (asleep) w.me('byte').sleeping = true; }, after(w) { if (asleep) w.me('byte').sleeping = false; } });
    assert.deepEqual([winner, !!D.help], ['zeus', false]);
  }
});

// Two gods do their attack together, and one of them is picked up. Before it has struck nobody has won by it: the other one ends it with a blow. After
// it nothing changes any more.
for (const struck of [false, true]) test(`Apollo and Artemis: she is picked up ${struck ? 'after' : 'before'} it has struck`, async () => {
  let drop = null, hits = null, blown = false;
  const { D, winner, written } = await fight('apollo', 'duck', { wants: { big: true, together: true, help: false, pair: null }, wins: 4, god: 'apollo', others: ['artemis'], at: [575, 845, 1220], during(w, D) {
    timeUp(w, D);
    blown ||= drop && !D.ultra && !!D.f.get(w.me('apollo')).attack;
    if (drop || !D.ultra?.friend || D.ultra.struck.size > 0 !== struck) return;
    drop = w.pickUp('artemis');
    hits = D.f.get(w.me('duck')).hp;
    assert.equal(!!D.won, struck);
  }, after: () => drop?.() });
  assert.ok(drop, 'they had begun');
  assert.deepEqual([hits > 0, blown], [!struck, !struck], 'then comes a blow of his own');
  assert.deepEqual([winner, D.f.get(D.result.loser).hp, written], ['apollo', 0, ['5']]);
});

// A window closes as it comes to the end, or right after the impact. The one the two are on takes their place away: nobody has won then, unless somebody
// had already. The one a friend is on takes the friend away. Any other one makes no difference.
const edge = (id, x1, x2, y) => ({ id, kind: 'edge', x1, x2, y }), OWN = edge('own', 300, 1300, 560), OTHER = edge('other', 20, 260, 420);
const AT_THE_END = D => D.favor?.ends, WON = D => D.won, CALLED = D => D.help?.booked;
for (const [what, { which, moment, wants, winner: wanted, on = 'own', others = [], ...rest }] of Object.entries({
  'their own, as it comes to the end, and a big attack was to come': { which: 'own', moment: AT_THE_END, wants: { big: true }, winner: null },
  'their own, as it comes to the end, and a blow was to come': { which: 'own', moment: AT_THE_END, wants: { big: false }, winner: null },
  'their own, right after the big attack has struck': { which: 'own', moment: WON, wants: { big: true }, winner: 'zeus' },
  'their own, right after the blow has struck': { which: 'own', moment: WON, wants: { big: false }, winner: 'zeus' },
  'another one, as it comes to the end, and a big attack was to come': { which: 'other', moment: AT_THE_END, wants: { big: true }, winner: 'zeus' },
  'another one, as it comes to the end, and a blow was to come': { which: 'other', moment: AT_THE_END, wants: { big: false }, winner: 'zeus' },
  "the friend's, as it is called to the attack of the two": { which: 'other', moment: CALLED, wants: { pair: 'hits' }, winner: 'zeus', on: 'floor', others: ['byte'], friendOn: 'other', at: [560, 760, 140] },
  "the friend's, right after the attack of the two has struck": { which: 'other', moment: WON, wants: { pair: 'hits' }, winner: 'bit', on: 'floor', others: ['byte'], friendOn: 'other', at: [560, 760, 140] },
})) test(`a window closes: ${what}`, async () => {
  let gone = false;
  const { winner, written } = await fight('zeus', 'bit', { wants: { help: false, ...(wants.pair ? {} : { pair: null, together: false }), ...wants }, surfaces: [OWN, OTHER], on, others, ...rest, during(w, D) {
    timeUp(w, D);
    if (!gone && moment(D)) { gone = true; w.screen.surfaces.splice(w.screen.surfaces.findIndex(s => s.id === which), 1); }
  } });
  assert.ok(gone);
  assert.deepEqual([winner, written], [wanted, wanted ? [wanted === 'zeus' ? '1' : '0'] : []]);
});
