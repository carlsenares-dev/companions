// An attack somebody drew for a companion's duels ("fight" in play-moments.js), as it is fought: whom it hits and where, how it ends however it is
// cut short, how often it comes, and its Show me. In the real runtime. Run: node --test tools/own-fights.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs, ids } from './lib/live.mjs';
import { fightOf, nameOf } from './lib/drawn-fights.mjs';
import { designOf, small } from './lib/drawn-skins.mjs';
import { leaningOf, madeOf, momentsOf } from './lib/our-plays.mjs';

const { duelOn } = await import('../engine/duel.js');
const { env } = await import('../engine/core.js');
const { asDrawing } = await import('../engine/block.js');
const { frame } = await import('../engine/clock.js');
const { spanOf } = await import('../engine/companion.js');
const { can, possible } = await import('../engine/catalog.js');
const { layOwn } = await import('../engine/own-play.js');
const { withPlays } = await import('../engine/plays.js');
const { attackOnce, rangeOf } = await import('../engine/fights.js');
const { airBeside, outline } = await import('../engine/bodies.js');
const { isPlayName, playsFor } = await import('../engine/plays-here.js');

const MADE = 'my-000000000001';                                             // one that somebody made from nothing: its attacks are in its design
function made(all) {
  const plain = { ...designOf(small()), id: 'bit' }, files = all.map((one, i) => fightOf(plain, { n: i + 1, ...one }));
  designs[MADE] = withPlays({ ...layOwn(plain, files.map(file => ({ for: 'bit', ...file }))).design, id: MADE });
  return files;
}
const WINDOWS = [{ id: 'left', kind: 'edge', x1: 60, x2: 1010, y: 270 }, { id: 'right', kind: 'edge', x1: 1060, x2: 1860, y: 390 }];
const wide = me => Math.max(...spanOf(me).map(Math.abs)) * me.s;
// A world with these; own: { [id]: [what fightOf takes, ...] }, the drawn attacks of each.
async function desk(ids, own, seed = 'drawn') {
  const files = Object.fromEntries(Object.entries(own).map(([id, all]) => [id, id === MADE ? made(all) : all.map((one, i) => fightOf(designs[id], { n: i + 1, ...one }))]));
  const world = await live(ids, { surfaces: WINDOWS, width: 1920, height: 1080, size: 6, seed, options: { gatherings: 'never' } });
  for (const [id, animations] of Object.entries(files)) if (id !== MADE) world.runtime.setOwn(id, { animations });
  await world.play(100);
  await world.until(() => ids.every(id => world.me(id).idle), 5000);        // (everybody has hopped once for joy: until then a hop of its own takes the dino back)
  for (const id of Object.keys(own)) assert.equal(world.me(id).design.moves.fight?.length, own[id].length, `${id}: laid in`);
  return Object.assign(world, { files, name: (id, i = 0) => nameOf(designs[id], files[id][i]) });
}
const isOff = me => !me.pose.variant && !me.jump && !me.rot && ['bw', 'bh', 'leg'].every(k => me.shape[k] === me.shapes[me.view === 'side' ? 'side' : 'normal'][k]);
// What it would begin in a duel in which that is what both have done so far. so: gap, far, id and how, as pickMove in fights.js has them.
const picksIn = (A, B, moves, ...so) => playsFor(A.design).fightMove({ live: () => false, f: new Map([[A, { moves, lastMove: moves.at(-1) }], [B, { hp: 3 }]]) }, A, B, ...so);
// One of them by itself on another companion, so far apart (pixels at screen size). each(world, A, B) after every frame.
async function once(world, a, b, { move = world.name(a), fate = 'hit', far = 20, right = true, each = () => {} } = {}) {
  const [A, B] = [a, b].map(world.me), x = right ? 330 : 700, side = right ? 1 : -1;
  world.place(a, 'left', x); world.place(b, 'left', x + side * (wide(A) + wide(B) + far * env.S));
  await world.play(150);
  let hits = null, over = false;
  world.runtime.commands.runPair(A, B, async (gA, gB) => { try { hits = await attackOnce(gA, gB, { move, fate, after: 700 }); } finally { over = true; } });
  await world.until(() => { each(world, A, B); return over; }, 9000);
  return hits;
}
const air = (A, B, now) => (A.x < B.x ? airBeside(outline(A, now), outline(B, now)) : airBeside(outline(B, now), outline(A, now))) / env.S;

test('a fight begun with either template lands once, on its hit picture, facing either way', async () => {
  for (const [way, view, hit] of [['bump', 'side', 2], ['hop', 'front', 5]]) {
    const file = madeOf(designs.bit, way, 'fight', { view });
    const world = await desk(['bit', 'clawd'], {}, way);
    try {
      world.runtime.setOwn('bit', { animations: [file] });
      await world.play(100);
      const A = world.me('bit'), [play] = A.design.plays;
      assert.equal(play.hit, hit, way);
      for (const right of [true, false]) {
        let frame;
        const each = () => {
          if (duelOn()?.f.get(A)?.attack?.firstAt !== undefined) frame ??= A.pose.variant;
        };
        assert.equal(await once(world, 'bit', 'clawd', { right, move: nameOf(designs.bit, file), each }), 1, way);
        assert.equal(frame, play.steps[hit][0], way);
      }
      assert.deepEqual(world.errors.map(String), []);
    } finally { await world.close(); }
  }
});

const SHAPES = { 'an arm': {}, 'a very long arm': { arm: 14 }, 'nothing that reaches out': { to: 'none', arm: 1 }, 'the first picture': { hit: 0 }, 'the last picture': { hit: 2 }, 'both ways, from the front': { view: 'front', to: 'both' }, 'and back again': { back: true } };
for (const [what, shape] of Object.entries(SHAPES)) test(`${what}: it hits once, in the picture that hits, where that one is at the other, whoever that is`, async () => {
  for (const foe of ['bee', 'dino', 'snowman', 'clawd', 'cerberus']) for (const right of [true, false]) {
    const world = await desk(['bit', foe], { bit: [shape] }, `${what} ${foe}`), said = `${foe} ${right ? 'to the right' : 'to the left'}`;
    try {
      const look = world.me('bit').design.plays[0].steps[shape.hit ?? 1][0];
      let hitIn = null, near = null, S = null, most = -Infinity;
      const each = (_, A, B) => {
        const D = duelOn(), f = D?.f.get(A);
        S ??= f?.attack ?? null;
        if (S && S.firstAt === undefined) { most = Math.max(most, -air(A, B, world.now)); hitIn = A.pose.variant; }
        else if (S && near === null) near = air(A, B, world.now);
      };
      assert.equal(await once(world, 'bit', foe, { right, each }), 1, said);
      assert.equal(S.misses, 0, said);
      assert.ok(near <= 14, `${said}: ${near} pixels of air as it hits`);
      assert.ok(most <= 3, `${said}: ${most} pixels inside the other one before it`);
      assert.ok(hitIn === null || world.me('bit').design.plays[0].steps.some(([one]) => one === hitIn) , look);
      await world.play(600);
      assert.ok(isOff(world.me('bit')), `${said}: ${JSON.stringify([world.me('bit').pose.variant, world.me('bit').shape])}`);
      assert.deepEqual(world.errors.map(String), []);
    } finally { await world.close(); }
  }
});

test('too close for a long arm it steps back first, and nobody is somewhere else all of a sudden', async () => {
  for (const foe of ['dino', 'clawd']) for (const right of [true, false]) {
    const world = await desk(['bit', foe], { bit: [{ arm: 14 }] }, `close ${foe}`);
    try {
      // (Until the blow. With its long arm out it would be put back in the frame of the blow, at once and all the way.)
      let was = null, most = 0, from = null, back = 0;
      const each = (_, ...both) => {
        const now = both.map(me => me.x), S = duelOn()?.f.get(both[0]).attack;
        if (was && S && S.firstAt === undefined) {
          from ??= now[0];
          most = Math.max(most, ...now.map((x, i) => Math.abs(x - was[i]) / env.S));
          back = Math.max(back, (right ? from - now[0] : now[0] - from) / env.S);
        }
        was = now;
      };
      assert.equal(await once(world, 'bit', foe, { far: 2, right, each }), 1);
      assert.ok(most < 6, `${foe}: ${most} pixels in one frame`);
      if (foe === 'dino') assert.ok(back > 5, `${foe}: ${back} pixels back before it hits`);   // (Clawd is so low that the arm goes over it)
    } finally { await world.close(); }
  }
});

test('one that hovers is hit wherever it is just then, up or down', async () => {
  for (const arm of [5, 14]) for (const right of [true, false]) for (let wait = 0; wait < 1100; wait += 100) {
    const world = await desk(['bit', 'bee'], { bit: [{ arm }] }, 'hovers');
    try {
      await world.play(wait);
      assert.equal(await once(world, 'bit', 'bee', { right }), 1, `an arm of ${arm} to the ${right ? 'right' : 'left'}, ${wait} ms later`);
      assert.deepEqual(world.errors.map(String), []);
    } finally { await world.close(); }
  }
});

test('one up in the air is hit too where the picture touches it, and a plain blow still goes past it', async () => {
  // (The picture that hits reaches forward from top to bottom. The other one is held up there until the blow.)
  const tall = (rows, i) => (i === 1 ? rows.map(row => row.replace(/([^.])(\.+)$/, (_, ink, gap) => ink + ink.repeat(gap.length))) : rows);
  for (const [move, wants] of [[undefined, 1], ['shove', 0]]) for (const right of [true, false]) {
    const world = await desk(['bit', 'bee'], { bit: [{ art: tall }] }, 'up there'), said = `${move ?? 'the drawn one'} to the ${right ? 'right' : 'left'}`;
    try {
      let low = Infinity, isUp = false;
      const each = (_, A, B) => {
        const S = duelOn()?.f.get(A).attack;
        if (!S || S.firstAt !== undefined) return;
        if (isUp) low = Math.min(low, B.jump / B.s);
        isUp = true;
        B.jump = 5 * B.s;
      };
      assert.equal(await once(world, 'bit', 'bee', { ...(move && { move }), right, each }), wants, said);
      assert.ok(low >= 4 && low < Infinity, `${said}: up ${low} of its squares`);
      assert.deepEqual(world.errors.map(String), []);
    } finally { await world.close(); }
  }
});

test('one that gets out of the way isn’t hit, and a picture that is nowhere near the other hits nobody', async () => {
  for (const foe of ['bee', 'dino', 'clawd']) for (const shape of [{}, { arm: 14 }, { to: 'none', arm: 1 }]) {
    const world = await desk(['bit', foe], { bit: [shape] }, `out ${foe}`);
    try {
      assert.equal(await once(world, 'bit', foe, { fate: 'out' }), 0, `${foe} ${JSON.stringify(shape)}`);
      assert.deepEqual(world.errors.map(String), []);
    } finally { await world.close(); }
  }
});

test('the blow is judged by that picture: with the other one put out of its reach just before, it goes past', async () => {
  const world = await desk(['bit', 'dino'], { bit: [{ times: [500, 200, 200] }] });
  try {
    let moved = false;
    const hits = await once(world, 'bit', 'dino', { each: (_, A, B) => { if (!moved && A.pose.variant && B.anchor) { moved = true; world.place('dino', 'left', B.x + 9 * env.S + wide(B)); } } });
    assert.deepEqual([moved, hits], [true, 0]);
  } finally { await world.close(); }
});

test('cut short at every tenth frame, nothing of it stays on', async () => {
  for (const how of ['another run', 'a hand', 'taken out', 'another skin', 'another animation']) {
    let ended = false;
    for (let at = 10; !ended; at += 10) {
      const world = await desk(['bit', 'dino'], { bit: [{ times: [300, 300, 300], back: true }] }, `cut ${at}`), said = `${how}, frame ${at}`;
      try {
        const [A, B] = ['bit', 'dino'].map(world.me), { runtime } = world;
        world.place('bit', 'left', 330); world.place('dino', 'left', 330 + wide(A) + wide(B) + 20 * env.S);
        await world.play(150);
        let over = false, hits = null, drop = null;
        runtime.commands.runPair(A, B, async (gA, gB) => { try { hits = await attackOnce(gA, gB, { move: world.name('bit'), after: 300 }); } finally { over = true; } });
        for (let i = 0; i < at && !over; i++) await world.frame();
        ended = over;
        if (how === 'another run') runtime.commands.run(A, async () => {});
        else if (how === 'a hand') { drop = world.pickUp('bit'); }
        else if (how === 'taken out') runtime.setOwn('bit', { animations: [] });
        else if (how === 'another skin') runtime.setCompanion('bit', { skin: 'gold' });
        else runtime.setOwn('bit', { animations: [fightOf(designs.bit, { n: 1, arm: 7, times: [100, 100] })] });
        await world.frame();
        if (how === 'taken out') assert.equal(A.pose.variant ?? null, null, said);
        if (how === 'a hand') { assert.equal(A.pose.variant ?? null, null, said); drop(); }
        await world.until(() => A.idle && B.idle, 12000);
        await world.play(500);
        assert.ok(isOff(A), `${said}: ${JSON.stringify([A.pose.variant, A.view, A.shape, A.jump, A.rot])}`);
        assert.ok(hits === null || hits <= 1, `${said}: ${hits} hits`);
        assert.deepEqual(world.errors.map(String), [], said);
      } finally { await world.close(); }
    }
  }
});

test('taken out before it hits, that blow comes to nothing; afterwards what has landed stays landed', async () => {
  for (const [when, wants] of [['before', 0], ['after', 1]]) {
    const world = await desk(['bit', 'dino'], { bit: [{ times: [400, 400, 400] }] });
    try {
      let out = false;
      const hits = await once(world, 'bit', 'dino', { each: (_, A) => {
        const S = duelOn()?.f.get(A).attack;
        if (!out && S && (when === 'before' ? A.pose.variant : S.firstAt !== undefined)) { out = true; world.runtime.setOwn('bit', { animations: [] }); }
      } });
      assert.deepEqual([out, hits], [true, wants], when);
      assert.deepEqual(world.errors.map(String), []);
    } finally { await world.close(); }
  }
});

test('one that hits late costs more, and more of them are gotten away from', async () => {
  const slow = [];
  for (const [first, power] of [[400, 1], [1200, 1], [1300, 1.5], [2400, 1.5]]) {
    const world = await desk(['bit', 'dino'], { bit: [{ times: [first, 200, 200] }] });
    try {
      world.place('bit', 'left', 330); world.place('dino', 'left', 500);
      const me = world.me('bit'), move = picksIn(me, world.me('dino'), ['own', 'jab'], 10, false);
      assert.equal(move.power, power, `${first}`);
      slow.push(move.slow);
    } finally { await world.close(); }
  }
  assert.deepEqual([slow[0], slow[1], slow[3]], [0, 0, 0.25]);
  assert.ok(slow[2] > 0 && slow[2] < 0.05);
});

test('in a duel it does cost that, and one that hits late misses more often', async () => {
  // (The other one only stands there and never gets away from a blow by itself, so what misses does so because it is slow.)
  const outs = {};
  for (const [name, times] of [['soon', [300, 200, 200]], ['late', [2400, 200, 200]]]) {
    let n = 0, out = 0;
    for (let i = 0; i < 10; i++) {
      const world = await desk(['clawd', 'dino'], { clawd: [{ times }] }, `late ${i}`);
      try {
        world.place('clawd', 'left', 300); world.place('dino', 'left', 560);
        await world.play(200);
        const [A, B] = ['clawd', 'dino'].map(world.me), t0 = world.now;
        world.runtime.commands.startDuel(A, B);
        let last = null;
        await world.until(() => {
          const D = duelOn(), f = D?.f.get(A), S = f?.attack;
          if (D) D.f.get(B).calm = true;
          if (S && S !== last) {
            last = S;
            if (isPlayName(f.lastMove)) { n++; if (S.fate === 'out') out++; assert.equal(S.power, name === 'late' ? 1.5 : 1); }
          }
          return world.now - t0 > 1500 && A.idle && B.idle;
        }, 120000);
        assert.deepEqual(world.errors.map(String), []);
      } finally { await world.close(); }
    }
    assert.ok(n >= 6, `${name}: ${n}`);
    outs[name] = out;
  }
  assert.equal(outs.soon, 0);
  assert.ok(outs.late > 0, `${outs.late} got away`);
});

// A whole duel. What a began, one after the other, and whether the other one was ever close to it.
async function duel(a, b, own, seed) {
  const world = await desk([a, b], { [a]: own }, seed), did = [];
  try {
    world.place(a, 'left', 300); world.place(b, 'left', 760);
    await world.play(200);
    const [A, B] = [a, b].map(world.me), t0 = world.now;
    world.runtime.commands.startDuel(A, B);
    let D = null, close = false, last = null;
    await world.until(() => {
      D ??= duelOn();
      const f = D?.f.get(A), S = f?.attack;
      if (D) close ||= Math.abs(A.y - B.y) < 8 * env.S && Math.abs(A.x - B.x) - wide(A) - wide(B) < 12 * env.S;
      if (S && S !== last) { last = S; did.push({ id: f.lastMove, S }); }
      return world.now - t0 > 1500 && A.idle && B.idle;
    }, 120000);
    assert.deepEqual(world.errors.map(String), [], `${a} and ${b} ${seed}`);
    assert.ok(isOff(A), `${a} and ${b} ${seed}`);
    return { ids: did.map(({ id }) => id), did, close };
  } finally { await world.close(); }
}
const KINDS = { 'a single attack of its own': ['chrome', 'dino'], 'several attacks': ['clawd', 'dino'], 'a god': ['ares', 'dino'], 'one that shoots': ['artemis', 'dino'], 'one made from nothing': [MADE, 'dino'] };
for (const [kind, [a, b]] of Object.entries(KINDS)) test(`${kind}: a drawn one comes in most duels, never twice running, and is at most half of what it begins`, async t => {
  let could = 0, came = 0, all = 0, drawn = 0, hit = 0;
  for (let i = 0; i < 24; i++) {
    const { ids, did, close } = await duel(a, b, [{}, { times: [300, 200, 200], arm: 3 }], `k${i}`), mine = ids.filter(isPlayName);
    assert.ok(mine.length <= Math.max(1, Math.ceil(ids.length / 2)), `${kind} ${i}: ${ids}`);
    ids.forEach((id, k) => { if (k && isPlayName(id)) assert.notEqual(id, ids[k - 1], `${kind} ${i}: ${ids}`); });
    assert.ok(ids.filter(id => id === 'own').length <= 2, `${kind} ${i}: ${ids}`);
    ids.forEach((_, k) => { const now = ids.slice(0, k + 1), n = now.filter(isPlayName).length; assert.ok(n <= Math.max(1, now.length / 2), `${kind} ${i}: ${now}`); });
    if (ids.length >= 3 && close) { could++; if (mine.length) came++; }
    all += ids.length; drawn += mine.length; hit += did.filter(({ id, S }) => isPlayName(id) && S.connected).length;
  }
  t.diagnostic(`${kind}: in ${came} of ${could} duels, ${drawn} of ${all} attacks, ${hit} of them hit`);
  assert.ok(could >= 8 && came >= 0.6 * could, `${came} of ${could}`);
  assert.ok(hit > 0);
});

// Only a bit in the middle of it, two squares each way.
const tiny = rows => { const c = rows[0].length >> 1, r = rows.length >> 1; return rows.map((row, i) => [...row].map((ch, j) => ((i === r || i === r - 1) && (j === c || j === c - 1) ? (ch === '.' ? row.replace(/\./g, '')[0] ?? ch : ch) : '.')).join('')); };
test('a picture that reaches less far than its body: it goes in until that one touches, and is all right again after it, a bit in every frame', async () => {
  for (const foe of ['dino', 'snowman', 'cerberus']) for (const right of [true, false]) for (const [hit, times] of [[0, [240]], [1, [200, 120, 200]]]) {
    const world = await desk(['bit', foe], { bit: [{ art: tiny, times, hit }] }), said = `${foe} ${right ? 'to the right' : 'to the left'}, ${times}`;
    try {
      let near = null, last = null, most = 0, S = null;
      const A = world.me('bit'), look = () => { if (last !== null) most = Math.max(most, Math.abs(A.x - last) / env.S); last = A.x; };
      const each = (_, A, B) => {
        S ??= duelOn()?.f.get(A)?.attack ?? null;
        if (S && near === null && S.firstAt !== undefined) near = air(A, B, world.now);
        if (S) look();
      };
      assert.equal(await once(world, 'bit', foe, { right, each }), 1, said);
      assert.ok(near <= 3, `${said}: ${near} pixels of air as it hits`);
      for (let i = 0; i < 40; i++) { await world.frame(); look(); }
      assert.ok(most < 6, `${said}: ${most} pixels in one frame`);
      assert.ok(isOff(A), said);
    } finally { await world.close(); }
  }
});
test('one that goes over the other one as it is drawn hits nobody, and its Show me has played all the same', async () => {
  const world = await desk(['bit', 'terminal'], { bit: [{ art: (rows, i) => (i === 1 ? rows.map((row, r) => (r ? row.replace(/[^.]/g, '.') : row.replace(/\./g, () => rows[rows.length >> 1].replace(/\./g, '')[0]))) : rows) }] });
  try {
    const [A, B] = ['bit', 'terminal'].map(world.me);
    world.place('bit', 'left', 330); world.place('terminal', 'left', 500);
    await world.play(100);
    let answer = null, D = null, seen = false;
    const look = A.design.plays[0].steps[1][0];
    world.runtime.showMe.play('bit', world.name('bit')).then(got => { answer = got; });
    await world.until(() => { D ??= duelOn(); seen ||= A.pose.variant === look; return answer; }, 20000);
    assert.deepEqual([answer.played, seen, D.hits], [true, true, 0]);
    await world.play(1500);
    assert.ok([A, B].every(isOff));
    assert.deepEqual(world.errors.map(String), []);
  } finally { await world.close(); }
});

// ---------- one that throws ----------
// From now on whoever asks this one for its pictures hears an error.
const breaks = play => Object.defineProperty(play, 'steps', { configurable: true, enumerable: false, get() { throw new Error('a broken animation'); } });
test('one for another moment that is broken is none of a duel’s business, nor of a Show me: both fight to the end and are still there', async () => {
  for (const as of ['walk', 'attack', 'idle', 'dance']) for (const drawn of [false, true]) {
    const world = await desk(['bit', 'dino'], {}, `broken ${as}`), said = `${as}${drawn ? ', beside one for a fight' : ''}`;
    try {
      const { runtime } = world, [A, B] = ['bit', 'dino'].map(world.me), file = momentsOf(designs.bit)[as], fight = fightOf(designs.bit, { n: 9 });
      runtime.setOwn('bit', { animations: [file, ...(drawn ? [fight] : [])] });
      if (as === 'walk' || as === 'attack') runtime.setCompanion('bit', { plays: { [as]: file.play.id } });
      const broken = A.design.plays.find(play => play.as === as);
      world.place('bit', 'left', 330); world.place('dino', 'left', 480);
      await world.play(100);
      const there = () => ['bit', 'dino'].filter(id => runtime.inspect.cast.includes(world.me(id))).join();
      runtime.commands.startDuel(A, B);
      await world.until(() => duelOn(), 3000);
      const D = duelOn();
      if (as === 'attack') D.f.get(A).moves.push('own', 'own');                // (its own attack, which asks for that one, has had its turns)
      breaks(broken);
      await world.until(() => there() !== 'bit,dino' || (D.over && A.idle && B.idle), 120000);
      assert.equal(there(), 'bit,dino', said);
      assert.ok(D.result && !D.result.off, `${said}: it was decided`);
      if (drawn) {
        let answer = null;
        runtime.showMe.play('bit', nameOf(designs.bit, fight)).then(got => { answer = got; });
        await world.until(() => answer || there() !== 'bit,dino', 20000);
        assert.deepEqual([answer?.played, there()], [true, 'bit,dino'], said);
      }
    } finally { await world.close(); }
  }
});

test('of two for a fight the one that is broken rests, and the other one goes on coming', async () => {
  for (const i of [0, 1]) {
    const world = await desk(['bit', 'dino'], { bit: [{}, {}] });
    try {
      const me = world.me('bit'), whole = world.name('bit', 1 - i), picks = () => picksIn(me, world.me('dino'), ['own', 'jab'], 10, false)?.id;
      world.place('bit', 'left', 330); world.place('dino', 'left', 500);
      breaks(me.design.plays[i]);
      assert.deepEqual([picks(), picks(), picks()], [whole, whole, whole]);
      assert.deepEqual([me.design.moves.fight, world.errors.map(({ message }) => message)], [[whole], ['a broken animation']]);
    } finally { await world.close(); }
  }
});

// The picture with that look can't be drawn.
function tears(design, look) {
  const { body } = asDrawing(design), part = [body, body.side].find(({ variants } = {}) => variants?.[look]).variants[look], row = part.art[2];
  part.art = [...part.art];
  Object.defineProperty(part.art, 2, { get() { if (new Error().stack.includes('rig.js')) throw new Error('a torn picture'); return row; } });
}
test('a picture of the other one that can’t be drawn is the other one’s: a drawn attack that is on its way just then hits it all the same', async () => {
  for (let ms = 0; ms <= 1000; ms += 50) {
    const world = await desk(['bit', 'dino'], { bit: [{}], dino: [{}] }), said = `after ${ms} ms`;
    try {
      const [A, B] = ['bit', 'dino'].map(world.me), [look] = B.design.plays[0].steps[0];
      tears(B.design, look);
      let since = null, is = false;
      // (It shows from the next frame on, after that one was drawn and before anybody's move goes on in it.)
      const each = () => { if (!is && duelOn()?.f.get(A)?.attack && world.now - (since ??= world.now) >= ms) { is = true; frame(() => { B.pose.variant = look; }); } };
      assert.equal(await once(world, 'bit', 'dino', { each }), 1, said);
      await world.play(600);
      assert.deepEqual([A, B].map(me => world.runtime.inspect.cast.includes(me)), [true, true], said);
      assert.equal(A.design.plays?.length, 1, `${said}: its own one is as it was`);
      assert.ok(world.errors.every(({ message }) => message === 'a torn picture'), `${said}: ${world.errors.map(String)}`);
    } finally { await world.close(); }
  }
});

test('one that is switched off never comes by itself', async () => {
  const world = await desk(['bit', 'dino'], { bit: [{}] });
  try {
    world.place('bit', 'left', 330); world.place('dino', 'left', 500);
    const me = world.me('bit'), name = world.name('bit'), picks = (...so) => picksIn(me, world.me('dino'), ['own', 'jab'], ...so)?.id ?? null;
    assert.deepEqual([picks(10, false), picks(34, false), picks(10, true), picks(10, true, 'push')], [name, name, name, name]);
    assert.deepEqual([picks(35, false), picks(14, true)], [null, null], 'nor from far away');
    world.place('dino', 'right', 1100);
    assert.equal(picks(10, false), null, 'nor at one that stands somewhere else');
    world.place('dino', 'left', 500);
    world.runtime.setCompanion('bit', { does: { [name]: false } });
    await world.play(50);
    assert.equal(can(me, name), false);
    assert.equal(picks(10, false), null);
    assert.equal(picks(10, false, name), name, 'and Show me still has it');
  } finally { await world.close(); }
});

test('Show me: it hits the other one once, nobody wins, and both are as they were, also one that is switched off', async () => {
  for (const [who, foe] of [['bit', 'dino'], ['clawd', 'dino'], ['ares', 'dino'], ['artemis', 'dino'], [MADE, 'dino']]) for (const off of [false, true]) {
    const world = await desk([who, foe], { [who]: [{}] }, `show ${who}`), name = world.name(who), said = `${who}${off ? ', switched off' : ''}`;
    try {
      const { runtime } = world, [A, B] = [who, foe].map(world.me);
      if (off) runtime.setCompanion(who, { does: { [name]: false } });
      world.place(who, 'left', 330); world.place(foe, 'left', 700);
      await world.play(100);
      assert.deepEqual(runtime.showMe.list(who).find(({ key }) => key === name), { key: name, action: name, partner: true }, said);
      let D = null, answer = null, seen = false;
      runtime.showMe.play(who, name).then(got => { answer = got; });
      await world.until(() => { D ??= duelOn(); seen ||= !!A.pose.variant; return answer; }, 20000);
      assert.deepEqual([answer.played, seen, D.hits, D.result.winner ?? null], [true, true, 1, null], said);
      await world.play(1500);
      assert.ok(isOff(A) && isOff(B) && runtime.inspect.cast.includes(B), said);
      assert.deepEqual(world.errors.map(String), [], said);
    } finally { await world.close(); }
  }
});

test('in a skin with drawings of its own it rests: it never comes, Show me says so, and put on in the middle that blow comes to nothing', async () => {
  let id = null, skin = null;
  for (const one of ids) {
    if (!designs[one].skins || !possible(designs[one], 'fight.duel') || skin) continue;
    [skin] = layOwn(designs[one], [{ for: one, ...fightOf(designs[one]) }]).design.plays?.[0]?.notIn ?? [];
    if (skin) id = one;
  }
  assert.ok(skin, 'there is one with such a skin');
  const foe = id === 'dino' ? 'clawd' : 'dino', world = await desk([id, foe], { [id]: [{ times: [400, 300, 200] }] });
  try {
    const me = world.me(id), name = world.name(id), its = me.design.plays[0].steps.map(([look]) => look);
    let worn = false;
    const hits = await once(world, id, foe, { each: () => { if (!worn && its.includes(me.pose.variant)) { worn = true; world.runtime.setCompanion(id, { skin }); } } });
    assert.deepEqual([worn, hits, its.includes(me.pose.variant)], [true, 0, false], `${id}, ${skin}`);
    await world.play(600);
    world.place(id, 'left', 330); world.place(foe, 'left', 500);
    assert.equal(picksIn(me, world.me(foe), ['own', 'jab'], 10, false), null);
    let answer = null;
    world.runtime.showMe.play(id, name).then(got => { answer = got; });
    await world.until(() => answer, 20000);
    assert.deepEqual(answer, { played: false, reason: 'skin' });
    assert.deepEqual(world.errors.map(String), []);
  } finally { await world.close(); }
});

test('Show me of one that is for now and then by the time the two stand there: it hits nobody, and no other attack comes in its place', async () => {
  for (const who of ['bit', 'clawd', 'chrome']) {
    const world = await desk([who, 'dino'], { [who]: [{}] }, `another moment ${who}`), name = world.name(who);
    try {
      const { runtime } = world, [A, B] = [who, 'dino'].map(world.me);
      world.place(who, 'left', 200); world.place('dino', 'left', 900);
      await world.play(100);
      let answer = null;
      runtime.showMe.play(who, name).then(got => { answer = got; });
      await world.until(() => A.moving || B.moving, 3000);
      runtime.setOwn(who, { animations: [leaningOf(designs[who], 'idle')] });
      assert.ok(A.design.moves.idle.includes(name) && !A.design.moves.fight?.length, `${who}: it is for now and then`);
      await world.until(() => answer, 20000);
      assert.deepEqual(answer, { played: false, reason: 'skin' }, who);
      assert.deepEqual(world.errors.map(String), [], who);
    } finally { await world.close(); }
  }
});

test('Show me of one that was deleted meanwhile does nothing to anybody', async () => {
  const world = await desk(['bit', 'dino'], { bit: [{}] });
  try {
    const name = world.name('bit');
    let answer = null, hits = 0;
    world.runtime.showMe.play('bit', name).then(got => { answer = got; });
    await world.play(50);
    world.runtime.setOwn('bit', { animations: [] });
    await world.until(() => { hits = Math.max(hits, duelOn()?.hits ?? 0); return answer; }, 20000);
    assert.deepEqual([answer.played, hits], [false, 0]);
    assert.deepEqual(world.errors.map(String), []);
    assert.equal(rangeOf(world.me('bit')), 'near');
  } finally { await world.close(); }
});
