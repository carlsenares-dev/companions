// Fights and pests without a browser: how one goes down when it's beaten, how a hit shows, and
// attacks that have to fit the pest. Run: node --test tools/fights.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setImmediate } from 'node:timers/promises';
import { BoundsCanvas } from './lib/bounds-canvas.mjs';
import { loadAbilities } from './lib/idle-recording.mjs';   // (it also stands in for the browser's canvas)
import { randomFrom, seedOf } from '../preview/gallery/random.js';

const { env, startRun, wait, Cancelled } = await import('../engine/core.js');
const { useClock, clockNow } = await import('../engine/clock.js');
const { ODDS } = await import('../engine/who-wins.js');
const { makeCompanion, drawCompanion, morph, snapShape, spotPoint, handPoint, reachOf, cast } = await import('../engine/companion.js');
const { initWorld, discoverLedges, FLOOR } = await import('../engine/world.js');
const { arrive, baseOf } = await import('../engine/travel.js');
const { props, drawStage, drawStageFront } = await import('../engine/stage.js');
const { toLab } = await import('../engine/color.js');
const { ability } = await import('../engine/abilities.js');
const { makePest, BUG_LOOKS, GLITCH_SCHEMES } = await import('../engine/pestkinds.js');
const fights = await import('../engine/fights.js');
const { duelOn } = await import('../engine/duel.js');
const fx = await import('../engine/particles.js');

const read = async path => JSON.parse(await readFile(new URL(`../companions/${path}`, import.meta.url)));
const designs = Object.fromEntries(await Promise.all((await read('index.json')).map(async id => [id, await read(`${id}/design.json`)])));
await loadAbilities(designs);

// Plays script(tokens) with these companions on the floor, `at` (their pixels) from the left, on a
// pretend clock; onFrame(ms, companions) after every frame drawn. Returns how long it took (ms).
async function play(ids, at, script, onFrame = () => {}, s = 4, seed = '') {
  const random = Math.random, frames = [], timers = [];
  let now = 100000;
  Math.random = randomFrom(seedOf(ids.join() + seed));
  useClock({ now: () => now, frame: cb => { frames.push(cb); }, later: (cb, ms = 0) => { timers.push({ cb, at: now + ms }); } });
  Object.assign(env, { S: s, W: 300 * s, H: 100 * s, MIN_S: 1, MAX_S: 8, unit: 1 });
  initWorld({ snapshot: () => ({ viewport: { width: env.W, height: env.H }, surfaces: [], floor: { y: 90 * s }, occluders: [] }) });
  props.clear(); fx.clear();
  const all = ids.map((id, i) => {
    const me = makeCompanion(designs[id], s);
    arrive(me, { ledge: FLOOR, dx: at[i] * s - FLOOR.geom().x1, rest: 'stand' }); snapShape(me);
    return me;
  });
  cast.splice(0, cast.length, ...all);
  const draw = () => {
    env.ctx = new BoundsCanvas().getContext('2d');
    drawStage(now); for (const me of all) drawCompanion(me, now); drawStageFront(now); fx.draw(now);
  };
  let done = false, failed = null;
  try {
    draw();
    script(all.map(startRun)).catch(e => { if (!(e instanceof Cancelled)) failed = e; }).finally(() => { done = true; });
    const t0 = now;
    while (!done && now - t0 < 30000) {
      now += 16;
      for (const t of timers.splice(0)) if (t.at <= now) t.cb(); else timers.push(t);
      for (const cb of frames.splice(0)) cb(now);
      await setImmediate();
      for (const me of all) {
        morph(me, now);
        const pt = me.anchor && !me.moving && spotPoint(me, me.anchor);
        if (pt) Object.assign(me, pt);
      }
      draw();
      onFrame(now - t0, all);
    }
    if (failed) throw failed;
    assert.ok(done, `${ids.join()}: still running after 30 s`);
    return now - t0;
  } finally {
    for (const me of all) me.gen++;
    Math.random = random; useClock(null); props.clear(); fx.clear();
  }
}

test('beaten, everyone sits down and pops: short, upright and in place, and nothing of it stays', async () => {
  const everyone = Object.keys(designs).map(id => [id, 4]), sizes = ['clawd', 'koro', 'ghost'].flatMap(id => [[id, 2], [id, 8]]);
  for (const [id, s] of [...everyone, ...sizes]) {
    let lean = 0, x0 = null, moved = 0, sat = false;
    const ms = await play([id], [100], ([g]) => fights.goDown(g), (t, [me]) => {
      x0 ??= me.x;
      lean = Math.max(lean, Math.abs(me.rot)); moved = Math.max(moved, Math.abs(me.x - x0));
      sat ||= me.pose.sit && me.shape.leg === 0;
      if (me.alpha === 0) assert.deepEqual([me.rot, me.jump, me.pose.sit, me.pose.variant, me.pose.eyes], [0, 0, false, null, 'center'], `${id}: its pose is put back`);
    }, s);
    assert.ok(ms <= 750, `${id}: takes ${ms} ms`);
    assert.ok(lean > 0.1 && lean < 0.3 && moved < 1, `${id}: reels on the spot (leans ${lean})`);
    assert.ok(sat && cast[0].alpha === 0, `${id}: sits down, then it's gone`);
  }
});

test('a hit shows on everyone at once, and never as a red body', async () => {
  for (const id of Object.keys(designs)) {
    const by = id === 'clawd' ? 'terminal' : 'clawd';
    let shown = 0;
    await play([by, id], [60, 60 + 22], ([a, b]) => fights.attackOnce(a, b, { ledges: () => [FLOOR] }), (t, [, me]) => {
      if (!me.tint) return;
      if (!shown) assert.notEqual(me.tint('hsl(120 82% 50%)'), 'hsl(120 82% 50%)', `${id}: a rainbow skin shows it too`);
      const own = me.look.color('@main', 0, 0, 0).slice(0, 7), lit = me.tint(own);
      const p = toLab(own), q = toLab(lit);
      shown = Math.max(shown, Math.hypot(...p.map((v, i) => v - q[i])));
      assert.ok(q[1] < Math.max(p[1] + 0.03, 0.06), `${id}: ${own} turns red (${lit})`);   // (OKLab's a: how red)
    });
    assert.ok(shown > 0.08, `${id}: the hit hardly shows (${shown.toFixed(3)})`);
  }
});

test('a host that stages a fight of its own has somebody beaten with nothing but who did it', async () => {
  for (const [id, up] of [['clawd', 0], ['ares', 0], ['ares', 40]]) {
    let end = null;
    await play([id, 'zeus'], [60, 90], async ([g, by]) => {
      const me = g.me;
      if (up) Object.assign(me, { anchor: null, moving: true, y: me.y - up * me.s });
      await fights.defeat(g, {}, by.me);
      end = [me.alpha, me.rot, me.jump, me.tint ?? null, me.y];
    });
    assert.deepEqual(end, [0, 0, 0, null, FLOOR.geom().y], `${id}, ${up} pixels up`);
  }
});

test('a defeat cut short on the way down leaves no glow', async () => {
  let lit = false, after = null;
  await play(['glyph'], [60], async ([g]) => {
    const me = g.me;
    Object.assign(me, { anchor: null, moving: true, y: me.y - 60 * me.s });
    const end = fights.defeat(g, { ledges: () => [FLOOR] }).catch(() => {});
    await wait(60, g);
    lit = !!me.tint;
    startRun(me);                                                     // (picked up: its run is over)
    await end;
    after = me.tint;
  });
  assert.ok(lit, 'it glows as it falls');
  assert.equal(after, null);
});

test('a pest knows its size', () => {
  Object.assign(env, { S: 1 });
  for (const [type, looks] of [['bug', BUG_LOOKS], ['glitch', GLITCH_SCHEMES]]) for (const look of Object.keys(looks)) {
    const pest = makePest(type, { s: 1, look, seed: 1 });
    const tops = Array.from({ length: 40 }, (_, i) => { env.ctx = new BoundsCanvas().getContext('2d'); pest.draw(i * 170); return -env.ctx.bounds[1]; });
    const usual = [...tops].sort((a, b) => a - b)[20];                 // (a glint or a stray pixel flies higher now and then)
    assert.ok(usual <= pest.tall && pest.back <= pest.tall && pest.back >= 5, `${type} ${look}: ${usual} high, says ${pest.back}/${pest.tall}`);
  }
});

// The pest can be bigger than the one that meets it: it came before everyone was made smaller.
const meetPest = (id, onFrame, s = 4, pestS = s) => {
  let pest = null;
  return play([id], [60], ([g]) => {
    const me = g.me, geo = FLOOR.geom();
    pest = makePest('bug', { owner: me, ledge: FLOOR, dx: me.x + 24 * me.s - geo.x1, x: me.x + 24 * me.s, y: geo.y, s: pestS, face: -1, look: 'ladybug', seed: 1 });
    props.add(pest);
    return ability(designs[id].moves.attack).attack(g, pest);
  }, (t, [me]) => onFrame(me, pest), s);
};

test('the crab\'s claw closes on the pest\'s back', async () => {
  let at = null;
  await meetPest('ferris', (me, pest) => { if (pest.hit && at === null) at = (me.y - handPoint(me, 'R').y) / me.s; });
  assert.ok(at !== null && Math.abs(at - 5) <= 1.5, `the claw closes ${at} up`);
  at = null;
  await meetPest('ferris', (me, pest) => { if (pest.hit && at === null) at = (me.y - handPoint(me, 'R').y) / me.s; }, 4, 6);
  assert.ok(at !== null && Math.abs(at - 7.5) <= 1.5, `a bigger pest: the claw closes ${at} up`);
});

for (const [name, ...sizes] of [['covers it', 4], ['covers a bigger one', 3, 7]]) test(`the container the pest is shipped in ${name}`, async () => {
  let high = null, tall = 0;
  const drawn = (pest, draw) => { env.ctx = new BoundsCanvas().getContext('2d'); draw(0); return pest.y - env.ctx.bounds[1]; };
  await meetPest('docker', (me, pest) => {
    if (high !== null) return;
    if (pest.alpha > 0) { tall = Math.max(tall, drawn(pest, pest.draw)); return; }
    high = drawn(pest, [...props].find(p => p.kind === 'container').drawFront);
    assert.ok(high >= tall, `the container is ${high} high, the pest ${tall}`);
  }, ...sizes);
  assert.ok(high !== null, 'it came down over the pest');
});

// A real duel in which nobody gets beaten: how many blows of each attack of `id` land on the other one.
async function blowsOf(id, foe = 'bit') {
  const attacks = new Map();
  await play([id, foe], [130, 160], ([a, b]) => {
    const over = fights.duel(a, b, { hits: [99, 99], ledges: () => [FLOOR] }), duel = fights.duelOn(), hit = b.me;
    let tint = hit.tint;
    // (Whoever is hit lights up, once for every blow that lands.)
    Object.defineProperty(hit, 'tint', { configurable: true, enumerable: true, get: () => tint, set(v) {
      tint = v;
      const S = v && duel.f.get(a.me).attack;
      if (S) attacks.set(S, (attacks.get(S) || 0) + 1);
    } });
    return over;
  });
  return [...attacks.values()];
}

test('one that is knocked flying in a duel is hit once, not again as it comes down', async () => {
  const throwers = ['goldfish', 'mantis-shrimp', 'ahuizotl', 'bee', 'cow', 'hedgehog', 'odd-sock', 'coffee', 'yoyo'];
  for (const id of throwers) {
    const blows = await blowsOf(id);
    assert.ok(blows.length > 0 && blows.every(n => n === 1), `${id}: its attacks that hit land ${blows.join(', ') || 'no'} blows`);
  }
});

test('a duel that is out of time: an attack under way is still fought out, nobody begins another, and it is over for both', async () => {
  let last = null, out = null, ended = null, more = 0, hp = null, D = null;
  const { strong } = ODDS;
  ODDS.strong = 0.5;                                   // (two who are even: nobody has anything to come yet)
  try { await play(['medusa', 'duck'], [90, 115], ([a, b]) => fights.duel(a, b, { hits: [7, 3], ledges: () => [FLOOR] }), t => {
    D ??= duelOn();
    if (!D || D.endAt === Infinity) return;
    const [medusa, duck] = D.fighters.map(me => D.f.get(me));
    // Its time runs out in the middle of the duck's attack, and neither is losing.
    if (last === null && duck.attack && !medusa.attack) { last = duck.attack; out = t; D.endAt = clockNow(); medusa.hp = 7; duck.hp = 3; hp = [7, 3]; }
    if (last === null || ended !== null) return;
    if (medusa.attack || (duck.attack && duck.attack !== last)) more++;
    if (D.over) ended = t;
  }); } finally { ODDS.strong = strong; }
  assert.ok(last !== null && last.done && hp, 'the duck attacked');
  assert.equal(more, 0);
  assert.ok(ended !== null && ended - out < 5000, `over ${ended - out} ms after its time was out`);
});

test('a friend an ultra strikes goes down right then, also when time runs out meanwhile, and is helped up again', async () => {
  let D = null, struck = null, down = null, gone = 0, sat = 0;
  await play(['ares', 'bit'], [90, 150], ([a, b]) => fights.duel(a, b, { hits: [1, 3], ledges: () => [FLOOR] }), (t, [, bit]) => {
    D ??= duelOn();
    if (!D || D.endAt === Infinity) return;
    const [ares, f] = D.fighters.map(me => D.f.get(me));
    ares.stands = true;
    if (D.ultra) D.endAt = Math.min(D.endAt, clockNow());
    if (D.ultra?.struck.has(bit)) struck ??= t;
    if (f.down) down ??= t;
    if (f.down && bit.pose.sit) sat++;
    if (struck !== null && bit.alpha < 0.5) gone++;
  });
  assert.ok(struck !== null, 'Ares used it');
  assert.ok(down !== null && down - struck < 400, `down ${down === null ? 'never' : `${down - struck} ms later`}`);
  assert.ok(sat > 20 && gone === 0, `it sat there for ${sat} frames and was gone for ${gone}`);
  assert.equal(D.result.winner.design.id, 'ares');
});

test('in a duel at the end of the screen all of a wide one stays on it: its wings, too', async () => {
  const wide = ['pegasus', 'anansi', 'fox'];
  for (const id of wide) for (const [at, other] of [[20, 38], [280, 262]]) {
    let stood = 0, reach = 0, past = 0;
    await play([id, 'duck'], [at, other], ([a, b]) => fights.duel(a, b, { hits: [9, 9], ledges: () => [FLOOR] }), (t, [me]) => {
      if (!duelOn() || !me.anchor || me.moving) return;
      reach = reachOf(me) * me.s; stood++;
      past = Math.max(past, reach - me.x, me.x + reach - env.W);
    });
    assert.ok(stood > 100 && past <= 0.5, `${id} from ${at}: it stood ${stood} frames, and up to ${past} px of its ${reach} to a side were past the end`);
  }
});

test('one attack by itself is over once the other is there again and on its feet, whatever was done to it', async () => {
  let taken = 0;
  for (const id of Object.keys(designs)) {
    let away = false;
    await play([id, 'bit'], [130, 152], async ([a, b]) => {
      await fights.attackOnce(a, b, { ledges: () => [FLOOR] });
      assert.ok(b.me.alpha === 1 && b.me.anchor && !b.me.moving, `${id}: after its attack the other is ${b.me.alpha < 1 ? 'gone' : 'still in the air'}`);
    }, (t, [, me]) => { away ||= me.alpha < 0.5; });
    taken += away;
  }
  assert.ok(taken > 3, `only ${taken} take the other away`);
});

test('one attack by itself can be a move that is asked for by its name', async () => {
  for (const id of ['ares', 'zeus', 'odd-sock']) {
    const moves = ability(designs[id].moves.attack).moves ?? [], usual = moves.map(m => m.move);
    const played = async move => {
      const seen = [];
      moves.forEach((m, i) => { m.move = { ...usual[i], attack: (...given) => { seen.push(m.id); return usual[i].attack(...given); } }; });
      try {
        let blows = 0;
        await play([id, 'bit'], [moves.length ? 120 : 138, 160], async ([a, b]) => { blows = await fights.attackOnce(a, b, { move, ledges: () => [FLOOR] }); });
        return [seen, blows];
      } finally { moves.forEach((m, i) => { m.move = usual[i]; }); }
    };
    for (const { id: move } of moves) assert.deepEqual((await played(move))[0], [move], `${id}'s ${move}`);
    // (One it doesn't have, or one with a single attack: what it does by itself.)
    const [seen, blows] = await played('no such move');
    assert.ok(moves.length ? seen.length === 1 : blows > 0, `${id} does what it would do`);
  }
});

// The two stand on a window's edge, high over the floor; run(tokens, the edge).
const onWindow = (id, run, onFrame, seed) => play([id, 'bit'], [130, 155], tokens => {
  const y = 50 * env.S;
  initWorld({ snapshot: () => ({ viewport: { width: env.W, height: env.H }, surfaces: [{ id: 'win', kind: 'edge', x1: 20, x2: env.W - 20, y }], floor: { y: 90 * env.S }, occluders: [] }) });
  const win = discoverLedges().find(l => l.id === 'win');
  for (const { me } of tokens) { arrive(me, { ledge: win, dx: me.x - win.geom().x1, rest: 'stand' }); snapShape(me); }
  return run(tokens, win);
}, onFrame, 4, seed);

test('on a window, whoever is set down after an attack stands on it again and doesn\'t drop through it', async () => {
  for (const [id, move] of [['poseidon', 'quake'], ['athena', 'olivestrike'], ['raccoon', 'peel'], ['robot', 'magnet'], ['hamster'], ['kasa-obake']]) {
    await onWindow(id, async ([a, b], win) => {
      await fights.attackOnce(a, b, { move, ledges: () => [win] });
      assert.equal(baseOf(b.me.anchor).id, 'win', `${id} ${move ?? ''}`);
    });
  }
  // The last blow of a duel as well, once the attack that struck it has let go of it.
  for (const id of ['hamster', 'kasa-obake']) {
    let last = null, D = null;
    await onWindow(id, ([a, b], win) => fights.duel(a, b, { hits: [99, 1], ledges: () => [win] }), (t, [, me]) => {
      D ??= duelOn();
      if (D?.over && me.alpha >= 0.5) last = me.y / env.S;                 // (where it is seen in the end)
    });
    assert.ok(Math.abs(last - 50) < 1, `${id}: beaten at ${last}, the window's edge is at 50`);
  }
  // And when the duel ends because the other one goes, in the middle of its attack.
  for (const id of ['hamster', 'raccoon', 'robot']) {
    let off = false;                                                         // (not every duel has the attack that takes hold of the other)
    for (let seed = 0; seed < 12 && !off; seed++) await onWindow(id, async ([a, b], win) => {
      await fights.duel(a, b, { hits: [99, 99], ledges: () => [win] });
      if (off) assert.equal(baseOf(b.me.anchor).id, 'win', id);
    }, (t, [a, b]) => {                                                      // (stuck in something, or held under the edge)
      const D = duelOn();
      if (!off && D && (D.f.get(b).heldBy && b.alpha < 0.5 || b.alpha >= 0.5 && b.y / env.S > 52)) { off = true; a.gen++; }
    }, seed || '');
    assert.ok(off, `${id} never had hold of it`);
  }
});
