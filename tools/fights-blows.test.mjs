// The plain blows everybody has beside its own attack (engine/blows.js): which ones suit whom, that they read as what they are, and that
// the own attack stays the special moment. In the real runtime. Run: node --test tools/fights-blows.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs, ids } from './lib/live.mjs';
import { overlap } from './fights/squares.mjs';

const { duelOn } = await import('../engine/duel.js');
const { env } = await import('../engine/core.js');
const { props } = await import('../engine/stage.js');
const { spanOf, isRound } = await import('../engine/companion.js');
const { ability } = await import('../engine/abilities.js');
const { attackStyle, walkStyle } = await import('../engine/catalog.js');
const { attackOnce, plains, rangeOf } = await import('../engine/fights.js');
const { BLOWS, SHOTS, push } = await import('../engine/blows.js');
const { airBeside, outline } = await import('../engine/bodies.js');

const WINDOWS = [{ id: 'left', kind: 'edge', x1: 60, x2: 1010, y: 270 }, { id: 'right', kind: 'edge', x1: 1060, x2: 1860, y: 390 }];
const desk = (some, seed) => live(some, { surfaces: WINDOWS, width: 1920, height: 1080, size: 6, seed, options: { gatherings: 'never' } });
const wide = me => Math.max(...spanOf(me).map(Math.abs)) * me.s;
const gap = (a, b) => (Math.abs(a.x - b.x) - wide(a) - wide(b)) / env.S;

// One blow of a's on b, so far apart (pixels), and all that's drawn meanwhile: look(now, A, B).
async function once(world, a, b, move, fate, far, look = () => {}, began = null) {
  const [A, B] = [a, b].map(world.me);
  world.place(a, 'left', 330); world.place(b, 'left', 330 + wide(A) + wide(B) + far * env.S);
  await world.play(150);
  let hits = null, over = false;
  const off = world.runtime.on('drawn', now => { if (!over) look(now, A, B); });
  world.runtime.commands.runPair(A, B, async (gA, gB) => { try { hits = await attackOnce(gA, gB, { move, fate, after: 700, began }); } finally { over = true; } });
  await world.until(() => over, 9000);
  off?.();
  return hits;
}
// Whether that ball is drawn over the other, more than its rim.
function covers(p, me, now) {
  const r = (p.r - 1) * env.S, { rows } = outline(me, now);
  let n = 0;
  for (let y = p.y - r; y < p.y + r; y += env.S) { const q = rows.get(Math.floor(y / env.S)); if (q && q[0] < p.x + r && q[1] > p.x - r) n++; }
  return n > 1;
}
// A whole duel; each(D, A, B) after every frame. What each did, one after the other: [{ by, id, final, connected }].
async function duel(a, b, seed, each = () => {}, at = ['left', 300, 'left', 760]) {
  const world = await desk([a, b], seed), did = [];
  try {
    world.place(a, at[0], at[1]); world.place(b, at[2], at[3]);
    await world.play(200);
    const [A, B] = [a, b].map(world.me);
    world.runtime.commands.startDuel(A, B);
    let D = null;
    const t0 = world.now, seen = new Set();
    await world.until(() => {
      D ??= duelOn();
      if (D) {
        for (const me of [A, B]) { const f = D.f.get(me), S = f.attack; if (S && !seen.has(S)) { seen.add(S); did.push({ by: me, id: f.lastMove, S }); } }
        each(D, A, B, world.now);
      }
      return world.now - t0 > 1500 && A.idle && B.idle;
    }, 90000);
    assert.deepEqual(world.errors.map(String), []);
    return { did, D, A, B };
  } finally { await world.close(); }
}

test('the own attack comes in every duel, never twice running nor more than twice, and nothing else is done twice running either', async () => {
  let own = 0, plain = 0, decided = 0, decidedOwn = 0;
  const kinds = [];
  for (const [a, b] of [['chrome', 'dino'], ['bee', 'cat'], ['fox', 'android'], ['duck', 'panda'], ['ghost', 'hedgehog']]) for (const seed of ['o1', 'o2', 'o3', 'o4', 'o5', 'o6']) {
    const { did } = await duel(a, b, seed);
    for (const id of [a, b]) {
      const mine = did.filter(q => q.by.design.id === id), single = !ability(attackStyle(designs[id])).moves;
      mine.forEach((q, i) => { if (i) assert.notEqual(q.id, mine[i - 1].id, `${id} in ${a} and ${b} ${seed}: ${mine.map(m => m.id)}`); });
      if (!single) continue;
      const n = mine.filter(q => q.id === 'own').length;
      assert.ok(n <= 2 && (n > 0 || mine.length < 4), `${id} in ${a} and ${b} ${seed}: ${mine.map(m => m.id)}`);
      own += n; plain += mine.length - n;
      if (mine.length >= 4) kinds.push(new Set(mine.map(q => q.id)).size);
      for (const q of mine) if (q.S.final && q.S.connected) { decided++; decidedOwn += q.id === 'own'; }
    }
  }
  // (And in one that lasts as long as it can, because nobody loses.)
  let most = 0;
  for (const seed of ['l1', 'l2', 'l3']) {
    const { did } = await duel('chrome', 'dino', seed, (D, A, B) => { if (!D.over) for (const me of [A, B]) D.f.get(me).hp = 3; });
    for (const id of ['chrome', 'dino']) {
      const mine = did.filter(q => q.by.design.id === id).map(q => q.id);
      most = Math.max(most, mine.length);
      assert.ok(mine.filter(q => q === 'own').length <= 2, `${id} ${seed}: ${mine}`);
    }
  }
  assert.ok(most > 6, `one that lasts: ${most} attacks at the most`);
  assert.ok(own > 10 && own < plain * 0.5, `${own} own attacks and ${plain} plain blows`);
  assert.ok(decidedOwn >= decided * 0.45, `${decidedOwn} of ${decided} duels were decided by the own attack`);
  assert.ok(kinds.filter(n => n >= 3).length >= kinds.length * 0.8, `different things each did: ${kinds}`);
});

test('everybody has blows that suit its body, none like its own attack, and few have the same ones', async () => {
  const sets = new Map();
  for (let i = 0; i < ids.length; i += 10) {
    const some = ids.slice(i, i + 10), world = await desk(some, 'suits');
    try {
      for (const me of some.map(world.me)) {
        const { id, body } = me.design, has = plains(me, false).map(m => m.id), feet = body.legs?.style === 'none' ? 0 : body.legs?.cols?.length ?? 4, sh = me.shapes.normal;
        const flies = ['fly', 'none'].includes(walkStyle(me.design)), says = `${id}: ${has}`;
        assert.ok(has.length >= 3 && has.length <= 4, says);
        if (has.includes('swipe')) assert.ok(body.arms?.style === 'block' && (body.arms.length ?? 4) >= 3, `${says}, without arms to swing`);
        if (has.includes('kick') || has.includes('slide')) assert.ok(feet > 0 && feet <= 2 && !isRound(me), `${says}, with ${feet} legs`);
        if (has.includes('buck')) assert.ok(body.side?.tail && feet > 0, `${says}, without hind legs`);
        if (has.includes('lash')) assert.ok(body.side?.tail?.angle >= 30, `${says}, without a tail (a cape is none)`);
        if (['cat', 'dog', 'fox', 'cerberus', 'cow'].includes(id)) assert.ok(!has.includes('kick') && !has.includes('slide'), `${says}, on all fours`);
        assert.equal(has.includes('swoop'), flies && has.includes('swoop'), `${says}: only one that flies swoops`);
        if (flies) assert.ok(!has.some(q => ['charge', 'slide', 'skim', 'roll', 'kick'].includes(q)), `${says}, and it flies`);
        if (isRound(me) && !flies && attackStyle(me.design) !== 'spikeball') assert.ok(has.includes('roll') || has.includes('jump'), `${says}, and it's a ball`);
        if (has.includes('skim')) assert.ok(sh.bw > 1.5 * (sh.bh + sh.leg) || !me.design.shapes, `${says}: it can't get down flat`);
        const key = [...has].sort().join(); sets.set(key, [...(sets.get(key) ?? []), id]);
      }
    } finally { await world.close(); }
  }
  const not = { dino: 'jump', bee: 'swoop', hedgehog: 'roll' };
  for (const [id, blow] of Object.entries(not)) assert.ok(![...sets].some(([key, who]) => who.includes(id) && key.split(',').includes(blow)), `${id}'s own attack looks like its ${blow}`);
  const most = [...sets].sort((a, b) => b[1].length - a[1].length)[0];
  assert.ok(sets.size >= 25 && most[1].length <= ids.length * 0.15, `${sets.size} different sets, and ${most[1].length} have ${most[0]}: ${most[1]}`);
});

// Every blow, by a block, a ball, a flat one, one that flies, one with many legs and a tail, and one of a fixed shape.
const near = [...BLOWS, push], BODIES = [['bit', 'chrome'], ['chrome', 'dino'], ['clawd', 'bit'], ['bee', 'clawd'], ['cerberus', 'fox'], ['snake', 'android']];
for (const [a, b] of BODIES) {
  test(`${a}'s plain blows: one that lands hits ${b} once, one that ${b} gets out of the way of never does, and the two are never drawn over each other`, async () => {
    const world = await desk([a, b], `blows:${a}`);
    try {
      for (const { id } of near) for (const fate of ['hit', 'out']) for (const far of [6, 20]) {
        let frames = 0;
        const over = [];
        const hits = await once(world, a, b, id, fate, far, (now, A, B) => { frames++; const o = overlap(A, B, now); if (o.n > 1) over.push(`${frames}: ${o.n} squares, ${o.wide} wide`); });
        const says = `${a}'s ${id}, ${fate}, from ${far}`, A = world.me(a), B = world.me(b);
        assert.equal(hits, fate === 'hit' ? 1 : 0, says);
        assert.ok(frames > 30 && over.length <= 1, `${says}: ${over.length} of ${frames} pictures, ${over.slice(0, 4).join('; ')}`);
        assert.ok(![...props].some(p => p.owner === A), `${says}: something of it stays`);
        await world.until(() => A.anchor && B.anchor, 1000);   // (after a swoop it is still up there, and comes down first)
        for (const me of [A, B]) assert.ok(Math.abs(me.rot) < 0.01, `${says}: ${me.design.id} is left turned by ${me.rot}`);
      }
    } finally { await world.close(); }
  });
}

test('an attack of its own with the name of a plain blow: the two are kept apart from the first moment, as with that blow', async () => {
  // (Any other attack of its own may take hold of the other one, so nobody keeps those apart.)
  for (const [a, b, move, kept] of [['sloth', 'bit', 'swipe', true], ['bit', 'dino', 'flick', true], ['sloth', 'bit', 'yawn', false]]) {
    const world = await desk([a, b], `named:${a}`), [A, B] = [a, b].map(world.me), its = ability(attackStyle(designs[a])).moves.find(({ id }) => id === move), says = `${a}'s ${move}`;
    const air = () => { const P = outline(A, world.now), Q = outline(B, world.now); return Math.max(airBeside(P, Q), airBeside(Q, P)) / env.S; };
    try {
      assert.ok(its && !its.blow && [...BLOWS, ...SHOTS].some(({ id }) => id === move) === kept, says);
      await world.until(() => A.idle && B.idle, 5000);         // (they hop once for joy first: until then the dino is where its own hop has it, wherever it is put)
      world.place(a, 'left', 500); world.place(b, 'left', 500 + 4 * env.S);
      await world.frame();
      assert.ok(air() < -2, `${says}: they stand in each other as it begins, ${air()}`);
      let begun = false, over = false;
      world.runtime.commands.runPair(A, B, async (gA, gB) => { begun = true; try { await attackOnce(gA, gB, { move, after: 300 }); } finally { over = true; } });
      await world.until(() => begun, 2000);
      await world.frame(); await world.frame();
      assert.equal(!!duelOn(), kept, says);
      if (kept) assert.ok(air() > 0.5, `${says}: ${air()} pixels of air`);
      await world.until(() => over, 20000);
      assert.deepEqual(world.errors.map(String), [], says);
    } finally { await world.close(); }
  }
});

test('a shot reaches one that takes it, goes past one that gets out of its way, and the one held back catches it as it comes down', async () => {
  const world = await desk(['snowman', 'bit'], 'shots');
  try {
    for (const { id } of SHOTS) for (const fate of ['hit', 'out']) for (const far of fate === 'hit' ? [45] : [28, 30, 32, 34, 36, 38, 40, 42, 44, 46]) {
      let through = 0, up = 0;
      const hits = await once(world, 'snowman', 'bit', id, fate, far, (now, A, B) => {
        up = Math.max(up, B.jump / env.S);
        // (A ball that flies through the other's picture, and doesn't hit it.)
        for (const p of props) if (p.owner === A && p.kind === 'shot' && covers(p, B, now)) through++;
      });
      const lands = fate === 'hit' || id === 'hold';                        // (that one can't be got out of the way of)
      assert.equal(hits, lands ? 1 : 0, `${id}, ${fate}`);
      if (!lands) assert.ok(through === 0, `${id} from ${far} flew through it in ${through} pictures`);
      if (id === 'hold') assert.ok(up > 5, `it didn't jump too early: ${up}`);
    }
  } finally { await world.close(); }
});

test('a sweep at the feet is jumped over, a jump stepped out from under, and a shove met by going back or over', () => {
  const ways = Object.fromEntries([...BLOWS, ...SHOTS].map(q => [q.id, Object.keys(q.ways).sort()]));
  for (const id of ['slide', 'skim']) assert.deepEqual(ways[id], ['over', 'vault'], id);
  assert.ok(ways.lash.includes('hop'));
  assert.ok(ways.jump.every(way => ['back', 'through'].includes(way)));
  assert.ok(ways.shove.every(way => ['back', 'over'].includes(way)));
  assert.ok(ways.kick.includes('under') && ways.swoop.includes('under') && [...ways.lob, ...ways.spike].every(way => !['under', 'through'].includes(way)));
});

test('what comes along the ground is hopped over, never ducked under', async () => {
  for (const [a, b, move, other] of [['jack-o-lantern', 'snowman', 'roll', 'spit'], ['snowman', 'artemis', 'bigball', 'throw'], ['artemis', 'snowman', 'hounds', 'moonarrow']]) {
    const world = await desk([a, b], `low:${a}`), ways = { [move]: [], [other]: [] };
    try {
      for (let n = 0; n < 10; n++) for (const one of [move, other]) {
        const [A, B] = [a, b].map(world.me);
        world.place(a, 'left', 250); world.place(b, 'left', 640);
        await world.play(100);
        let over = false;
        world.runtime.commands.runPair(A, B, async (gA, gB) => { try { await attackOnce(gA, gB, { move: one, fate: 'out', began: q => ways[one].push(q.S.way) }); } finally { over = true; } });
        await world.until(() => over, 12000);
      }
    } finally { await world.close(); }
    assert.ok(ways[move].length === 10 && !ways[move].includes('under'), `${a}'s ${move}: ${ways[move]}`);
    assert.ok(ways[other].includes('under'), `${a}'s ${other}, up in the air: ${ways[other]}`);
  }
});

test('what stays where it struck is hopped away from, not leapt into or ducked under', async () => {
  const world = await desk(['notion', 'chrome'], 'stays'), ways = [];
  try {
    let S = null, on = 0, seen = 0;
    // (The box that gets ticked: a little to the left of where the other one was, and there for a while yet.)
    const looks = (now, A, B) => {
      if (!S?.missed || ![...props].some(p => p.kind === 'notionTask' && p.alpha > 0.5)) return;
      seen++;
      if (covers({ x: S.x - 9 * A.s, y: S.y - A.s, r: 2.5 }, B, now)) on++;
    };
    for (let n = 0; n < 10; n++) assert.equal(await once(world, 'notion', 'chrome', null, 'out', 30 + 2 * n, looks, q => { S = q.S; ways.push(S.way); }), 0);
    assert.ok(seen > 100, `it was seen for ${seen} frames`);
    assert.equal(on, 0, `on top of it for ${on} frames: ${ways}`);
  } finally { await world.close(); }
  assert.ok(ways.length === 10 && !ways.some(way => ['through', 'under'].includes(way)), ways.join());
});

test('one with many shots of its own never throws a ball instead', async () => {
  const did = [];
  for (const [a, b] of [['artemis', 'ares'], ['artemis', 'chrome']]) for (const seed of ['b1', 'b2', 'b3']) did.push(...(await duel(a, b, seed)).did.filter(q => q.by.design.id === 'artemis').map(q => q.id));
  assert.ok(did.length > 20 && new Set(did).size >= 5, did.join());
  assert.deepEqual(did.filter(id => SHOTS.some(q => q.id === id)), []);
});

test('one that shoots pushes the other off too when it is caught, and not only runs, and each shows more than one kind of shot', async () => {
  let pushed = 0, off = 0, away = 0;
  for (const [a, b] of [['skeleton', 'dino'], ['zombie', 'bit'], ['frog', 'panda'], ['snowman', 'chrome']]) for (const seed of ['p1', 'p2', 'p3', 'p4']) {
    const was = {};
    const { did } = await duel(a, b, seed, (D, A, B) => { const doing = D.f.get(A).doing; if (doing !== was.doing) { was.doing = doing; if (doing === 'gets away') away++; } });
    const pushes = did.filter(q => q.id === 'push'); pushed += pushes.length;
    off += pushes.filter(q => q.S.connected || q.S.missed).length;
  }
  assert.ok(pushed >= 3 && off >= pushed * 0.6 && away > 0, `${pushed} pushes, ${off} of them done, ${away} times it got away`);
  const shots = new Set();
  for (const seed of ['s1', 's2', 's3']) for (const q of (await duel('snowman', 'jack-o-lantern', seed)).did) shots.add(q.id);
  assert.ok(SHOTS.filter(q => shots.has(q.id)).length >= 3, [...shots].join());
});

test('an own attack that jumps on the other comes down on the ground once that one is gone, and seeds still flying fall short', async () => {
  const world = await desk(['bit', 'jack-o-lantern', 'snowman'], 'gone');
  try {
    let low = Infinity, high = 0, stood = null;
    // (Over the place where the other one stood.)
    const leaps = (now, A, B) => { stood ??= B.x; high = Math.max(high, A.jump / A.s); if (high > 8 && Math.abs(A.x - stood) < 2 * env.S) low = Math.min(low, A.jump / A.s); };
    assert.equal(await once(world, 'bit', 'jack-o-lantern', 'squash', 'out', 8, leaps), 0);
    assert.ok(high > 12, `it leapt ${high}`);
    assert.ok(low < 3, `it came down only to ${low} above the ground`);
    // One that throws several: those still on their way when it's gone fall down before they get where it was, and none goes through it.
    for (const [id, move, foe] of [['jack-o-lantern', 'spray', 'bit'], ['bit', 'flick', 'jack-o-lantern'], ['snowman', 'volley', 'bit']]) for (const far of [30, 34, 38, 42, 46, 50]) {
      let S = null, on = 0, through = 0;
      const flying = (now, A, B) => {
        if (!S?.missed) return;
        for (const p of props) if (p.owner === A) for (const q of p.pixels?.filter(q => q.flying) ?? p.list?.filter(q => q.on) ?? (p.kind === 'snowball' && !p.held && (p.alpha ?? 1) > 0.5 ? [p] : [])) {
          if (Math.abs(q.x - S.x) < 2 * env.S && Math.abs(q.y - S.y) < 4 * env.S) on++;
          if (covers({ x: q.x, y: q.y, r: 2.5 }, B, now)) through++;
        }
      };
      assert.equal(await once(world, id, foe, move, 'out', far, flying, q => { S = q.S; }), 0, `${id} ${move}`);
      assert.ok(S.missed);
      assert.deepEqual([on, through], [0, 0], `${id} ${move} from ${far}, ${S.way}: on to where it was, and through it`);
    }
  } finally { await world.close(); }
});

test('what flies in a duel is big enough to be seen, about a third of whoever throws it', async () => {
  for (const [id, move] of [['bit', 'flick'], ['snowman', 'throw'], ['snowman', 'volley'], ['jack-o-lantern', 'spit'], ['jack-o-lantern', 'spray'], ['snowman', 'flick'], ['bee', 'spike'], ['jack-o-lantern', 'hold']]) {
    const world = await desk([id, 'chrome'], `big:${id}:${move}`);
    try {
      let most = 0;
      const look = (now, A) => {
        for (const q of props) {
          if (q.owner !== A || !q.drawFront) continue;
          // What it covers, counted in squares of the one that throws it.
          const real = env.ctx; let area = 0;
          env.ctx = { globalAlpha: 1, fillStyle: '', save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, beginPath() {}, fill() {}, drawImage() {}, fillRect(x, y, w, h) { area += w * h; } };
          try { q.drawFront(now); } finally { env.ctx = real; }
          most = Math.max(most, area / A.s ** 2);
        }
      };
      await once(world, id, 'chrome', move, 'hit', 24, look);
      const wide = world.me(id).shapes.normal.bw;
      assert.ok(most >= 0.075 * wide * wide, `${id} ${move}: ${most.toFixed(1)} squares, ${wide} wide itself`);
    } finally { await world.close(); }
  }
});

// ---------- what was there before the blows, and had no test ----------
test('while one lets go its biggest, the other stands in awe and doesn\'t strike', async () => {
  let awe = 0, all = 0, struck = 0, ultras = 0;
  for (let k = 0; k < 40 && ultras < 3; k++) {
    const [a, b] = [['zeus', 'poseidon'], ['ares', 'hades'], ['athena', 'zeus']][k % 3], seed = `u${k}`;
    let U = null, since = 0;
    await duel(a, b, seed, (D, A, B, now) => {
      if (D.ultra && D.ultra !== U) { U = D.ultra; since = now; ultras++; }
      if (!D.ultra?.on || now - since < 150) return;
      const f = D.f.get(D.ultra.by === A ? B : A);
      if (f.down || D.ultra.struck.has(f.me) || D.ultra.claimed.has(f.me)) return;
      const { eyes, armL, armR } = f.me.pose;
      all++; awe += eyes === 'wide' && armL === 'up' && armR === 'up'; struck += !!f.attack;
    });
  }
  assert.ok(ultras >= 3 && all > 60 && awe >= all * 0.95 && !struck, `${ultras} of them, ${awe} of ${all} pictures in awe, striking in ${struck}`);
});

test('a winner far off gets to the other in one leap to help it up', async () => {
  let met = 0, leapt = 0, far = 0;
  for (const seed of ['w1', 'w2', 'w3', 'w4', 'w5', 'w6']) {
    let from = null, top = 0, lo = Infinity;
    const { A, B, D } = await duel('skeleton', 'bit', seed, (D, A, B) => {
      if (!D.result?.winner || !D.result.loser) return;
      const W = D.result.winner, L = D.result.loser;
      from ??= gap(W, L);
      if (D.met === undefined && W.moving !== undefined) { top = Math.max(top, (W.jump || 0) / env.S); lo = Math.min(lo, gap(W, L)); }
    });
    if (from === null || !D.met) continue;
    met++;
    if (from > 26) { far++; leapt += top > 8; }
    assert.ok(gap(A, B) < 12, `${seed}: ${gap(A, B)} apart in the end`);
  }
  assert.ok(met >= 3 && far >= 1 && leapt >= far * 0.6, `${met} met, ${far} from far off, ${leapt} of them with a leap`);
});

test('two that shoot mostly don\'t come down on the surface the other is on', async () => {
  let there = 0, went = 0;
  for (const seed of ['c1', 'c2', 'c3', 'c4', 'c5', 'c6']) {
    const was = new Map();
    await duel('snowman', 'jack-o-lantern', seed, (D, A, B) => {
      for (const me of [A, B]) {
        const goes = D.f.get(me).doing === 'goes elsewhere', foe = me === A ? B : A;
        if (goes) was.set(me, true);
        else if (was.get(me) && me.anchor && foe.anchor && !me.moving) { was.delete(me); went++; there += Math.abs(me.y - foe.y) < 4; }
      }
    }, ['left', 500, 'right', 1400]);
  }
  assert.ok(went >= 5 && there <= went * 0.6, `${went} times it went elsewhere, ${there} of them to where the other was`);
});
