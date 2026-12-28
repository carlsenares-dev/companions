// The giant that fights (engine/abilities/playergiantfight.js), on a pretend clock and a stand-in screen: everybody it is for is struck
// once, wherever they stand and whatever the skin; it stays on its surface and under the top of the screen; two giants never get into each
// other; and nothing of it stays behind, also when it is cut short.
//   node --test tools/skins-giant.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeStage, crooked, props, cast, env, FLOOR } from './lib/pretend-stage.mjs';
import { testDesign } from './skin/test-design.mjs';
import { TEST_SKINS } from './skin/test-skins.mjs';

const { default: giantfight, roomFor, roomForTwo, barred } = await import('../engine/abilities/playergiantfight.js');
await import('../engine/abilities/playerarmor.js');
const { BLOCKS } = await import('../engine/abilities/playerblocks.js'), { PLANS } = await import('../engine/plans.js');
const read = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const designs = Object.fromEntries(['clawd', 'duck', 'zeus'].map(id => [id, read(id)])), skins = Object.fromEntries(Object.keys(TEST_SKINS).map(key => [key, testDesign(key)]));
const twin = design => ({ ...design, id: `${design.id}-2` }), ARMOR = Object.keys(PLANS.player.adds.clothes), giants = () => [...props].filter(p => p.kind === 'giant');

// Where the parts of a giant are on screen now: a turned box each, as they are painted ({ part, corners }).
function boxesOf(giant, now) {
  const real = env.ctx, found = [], stack = [];
  let m = [1, 0, 0, 1, 0, 0];
  const by = ([a, b, c, d, e, f]) => { const [A, B, C, D, E, F] = m; m = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F]; };
  env.ctx = { save() { stack.push(m); }, restore() { m = stack.pop(); }, translate: (x, y) => by([1, 0, 0, 1, x, y]), scale: (x, y) => by([x, 0, 0, y, 0, 0]), rotate: t => by([Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), 0, 0]),
    beginPath() {}, rect() {}, clip() {}, drawImage(canvas, x, y, w, h) {
      const b = canvas.getContext('2d').bounds, k = w / canvas.width, l = x + b[0] * k, t = y + b[1] * k, r = x + b[2] * k, u = y + b[3] * k;
      if (b[2] > b[0]) found.push([[l, t], [r, t], [r, u], [l, u]].map(([X, Y]) => ({ x: m[0] * X + m[2] * Y + m[4], y: m[1] * X + m[3] * Y + m[5] })));
    } };
  try { giant.draw(now); } finally { env.ctx = real; }
  return found;
}
// How deep two turned boxes are in each other, in screen pixels (0 or less: apart).
function depth(a, b) {
  let least = Infinity;
  for (const box of [a, b]) for (const i of [0, 1]) {
    const dx = box[i + 1].x - box[i].x, dy = box[i + 1].y - box[i].y, l = Math.hypot(dx, dy), on = p => (p.x * -dy + p.y * dx) / l;
    least = Math.min(least, Math.max(...a.map(on)) - Math.min(...b.map(on)), Math.max(...b.map(on)) - Math.min(...a.map(on)));
  }
  return least;
}

// How many giants are up whose builder does something else by now, is in a hand or gone. (`up`: whose they are, from the first time they are seen.)
function alone({ me, others, up }) {
  const all = giants();
  all.forEach((p, i) => { if (!up.has(p)) { const who = [me, others[0]][up.size && i]; up.set(p, { who, gen: who.gen }); } });
  return all.filter(p => { const { who, gen } = up.get(p); return ['builds', 'stands'].includes(p.phase) && (!cast.includes(who) || who.held || who.gen !== gen); }).length;
}

// One fight: who does it at `at` (companion pixels) and its targets [[design, x], ...]. each({ now, me, others, struck }): asked every frame, true
// ends the watching (the attack goes on); cut: what happens, after how many ms, and 600 ms after that.
async function fight({ who = skins.gardener, at = 120, foes = [[designs.clawd, 200]], s = 4, w = 480, h = 270, windows = [], on = 'floor', dress = null, block, seed = 1, fps = 60, cut = null, each = null }) {
  const stage = makeStage({ seed, s, w, h, windows, fps }), me = stage.add(who, on, at, { block }), others = foes.map(([design, x, where = 'floor']) => stage.add(design, where, x)), struck = [], out = { stage, me, others, struck, up: new Map(), stood: 0 };
  if (dress) me.outfit = { ...me.outfit, ...dress };
  try {
    await stage.play(100);
    const t0 = stage.now();
    let over = null, cutAt = null;
    stage.run(me, g => giantfight.ultra(g, others, o => { struck.push({ who: o, at: stage.now() - t0, x: o.x, y: o.y, alpha: o.alpha }); stage.run(o, async () => {}); return true; })).then(() => { over ??= stage.now() - t0; });
    await stage.play(12000, () => {
      const now = stage.now() - t0;
      if (cut && cutAt === null && now >= cut.at) { cutAt = now; cut.does(out); }
      const left = alone(out);
      if (cutAt !== null && now > cutAt + 60) out.stood += left;
      each?.({ ...out, now });
      return over !== null;
    });
    out.over = over;
    if (cut) { await stage.play(60); out.stood += alone(out); }
    if (cut?.then) { await stage.play(600); cut.then(out); }
    // (From up there it can be a while under a parachute.)
    await stage.play(15000, () => [me, ...others].every(o => !cast.includes(o) || (o.anchor && !o.moving)));
    await stage.play(5000);
    out.left = [...props].map(p => p.kind);
    return Object.assign(out, { errors: [...stage.errors], crooked: [me, ...others].filter(o => cast.includes(o)).map(o => [o.design.id, crooked(o)]).filter(([, off]) => off.length), high: [me, ...others].filter(o => cast.includes(o) && !o.held && !o.anchor) });
  } finally { stage.done(); }
}
const clean = (q, what) => {
  assert.deepEqual(q.errors.map(String), [], what);
  assert.deepEqual(q.left, [], `${what}: nothing of it is left`);
  assert.deepEqual(q.high.map(o => o.design.id), [], `${what}: everybody is on something`);
  assert.deepEqual(q.crooked, [], `${what}: everybody stands as before`);
};
const once = (q, what) => assert.deepEqual(q.struck.map(o => o.who.design.id).sort(), q.others.map(o => o.design.id).sort(), `${what}: everybody struck, once`);

test('everybody it is for is struck once, wherever they stand, and nothing is left of it', async () => {
  for (const [at, x] of [[120, 200], [200, 120], [20, 60], [460, 400], [30, 450], [240, 262], [470, 440]]) {
    const q = await fight({ at, foes: [[designs.clawd, x], [designs.duck, 240], [designs.zeus, 60]] }), what = `from ${at} at ${x}`;
    once(q, what); clean(q, what);
    assert.ok(q.over > 5000 && q.over < 7000, `${what}: over after ${q.over} ms`);
    const [first, ...rest] = q.struck;
    assert.equal(first.who, q.others[0], `${what}: its opponent first`);
    for (const o of rest) assert.ok(o.at - first.at >= 0 && o.at - first.at < 700, `${what}: the others with it`);
  }
});

test('every skin: slim arms and thick ones, hats, armor, each of its cushions, every size', async () => {
  const cases = Object.keys(skins).map((key, i) => ({ who: skins[key], block: BLOCKS[i % BLOCKS.length].id, dress: { body: ARMOR[i % ARMOR.length] } }));
  cases.push({ dress: { head: 'tophat' } }, { dress: { head: 'crown', body: ARMOR[0] } }, ...[1, 2, 3, 5, 6].map(s => ({ s, w: 1920 / s, h: 1080 / s, at: 960 / s, foes: [[designs.clawd, 960 / s + 60]] })));
  for (const one of cases) { const q = await fight(one), what = `${(one.who ?? skins.gardener).id}, ${JSON.stringify(one.dress ?? null)}, size ${one.s ?? 4}`; once(q, what); clean(q, what); }
});

test('it stays on the screen, and its opponent is seen in the blow', async () => {
  for (const [w, h, s] of [[760, 480, 3], [1440, 900, 4], [1920, 1080, 5]]) for (const [at, x] of [[0.1, 0.3], [0.6, 0.35], [0.9, 0.75]]) {
    let top = Infinity, left = Infinity, right = -Infinity;
    const q = await fight({ s, w: w / s, h: h / s, at: at * w / s, foes: [[designs.clawd, x * w / s]], each: ({ now, stage, me }) => {
      const [giant] = giants();
      if (giant?.phase !== 'stands') return;
      for (const c of boxesOf(giant, stage.now()).flat()) { top = Math.min(top, c.y); left = Math.min(left, c.x); right = Math.max(right, c.x); }
      if (now < 4900) top = Math.min(top, me.y - 8 * s);
    } }), what = `${w} by ${h} at size ${s}, from ${at}`;
    assert.ok(top > 0, `${what}: under the top of the screen (${Math.round(top)})`);
    assert.ok(left > -2 * s && right < w + 2 * s, `${what}: between its sides (${Math.round(left)} to ${Math.round(right)})`);
    once(q, what);
    assert.ok(q.struck[0].alpha === 1 && q.struck[0].x > 0 && q.struck[0].x < w, `${what}: it lies on the screen`);
  }
});

test('whatever the small one does with its arms, the giant does in the same frame', async () => {
  let compared = 0, moved = new Set();
  await fight({ each: ({ me }) => {
    const [giant] = giants();
    if (giant?.phase !== 'stands' || me.moving === false || !giant.owner) return;
    const c = giant.crown();
    if (Math.abs(me.x - c.x) > 0.01 || Math.abs(me.y - c.y) > 0.01) return;   // (not up there any more)
    for (const arm of ['armL', 'armR']) { assert.ok(Math.abs(me.pose[arm] - Math.max(0, giant.pose[arm])) < 1e-9, `${arm}: ${me.pose[arm]} up there, ${giant.pose[arm]} below`); moved.add(Math.round(giant.pose[arm] * 10)); }
    assert.equal(me.pose.eyes, giant.pose.eyes);
    compared++;
  } });
  assert.ok(compared > 150 && moved.size > 15, `${compared} frames, ${moved.size} different positions`);
});

test('two skins: never one giant inside the other, also when they are the same skin', async () => {
  for (const [a, b] of [['gardener', 'keeper'], ['knight', 'knight'], ['courier', 'soot'], ['reefling', 'courier']]) for (const [at, x] of [[200, 262], [290, 170]]) {
    const foe = a === b ? twin(skins[b]) : skins[b], arms = new Set();
    let worst = 0, when = 0, struck = 0, then = 0, both = 0;
    const q = await fight({ who: skins[a], at, foes: [[foe, x], [designs.duck, 40]], each: ({ now, stage }) => {
      const up = giants().filter(p => p.phase === 'stands');
      if (up.length < 2) return;
      both++;
      const [one, other] = up.map(p => boxesOf(p, stage.now())), u = up[0].u;
      arms.add(`${one.length}/${other.length}`);
      // The last box painted is the body with its head.
      const bodies = depth(one.at(-1), other.at(-1)) / u, limbs = Math.max(...[[one.at(-1), other], [other.at(-1), one]].flatMap(([p, all]) => all.slice(0, -1).map(box => depth(p, box) / u)));
      if (bodies > worst) { worst = bodies; when = now; }
      if (limbs > struck) { struck = limbs; then = now; }
    } }), what = `${a} and ${b} from ${at}`;
    once(q, what); clean(q, what);
    assert.ok(both > 60, `${what}: both stand there for a while (${both} frames)`);
    assert.ok(worst < 3, `${what}: one body ${worst.toFixed(1)} of the giant's pixels deep in the other after ${Math.round(when)} ms`);
    assert.ok(struck < 18, `${what}: an arm or a leg ${struck.toFixed(1)} deep in the other's body after ${Math.round(then)} ms`);
    assert.ok(arms.has('5/5') && arms.has('4/5') && arms.has('4/4'), `${what}: one loses an arm, the other a leg (${[...arms]})`);
  }
});

// In somebody's hand, which nobody else takes it out of.
let hand = null;
function hold({ stage }, o) { stage.pickUp(o); hand = { o, x: o.x, y: o.y }; }

test('cut short at any moment, nobody stays up there, turned or without a place, and the giant comes apart', async () => {
  const cuts = {
    picked: { does: o => hold(o, o.me), then: ({ stage, me }) => stage.letGo(me) },
    gone: { does: ({ stage, me }) => stage.leave(me) },
    told: { does: ({ stage, me }) => { stage.run(me, async () => {}); } },
    'other picked': { does: o => hold(o, o.others[0]), then: ({ stage, others: [foe] }) => stage.letGo(foe) },
    'other gone': { does: ({ stage, others: [foe] }) => stage.leave(foe) },
  };
  for (const foe of [designs.clawd, skins.keeper]) for (const [name, { does, then }] of Object.entries(cuts)) for (const at of [200, 330, 620, 1100, 1800, 2350, 2700, 3200, 3900, 4400, 5000, 5600]) {
    const what = `${foe.id}, ${name} after ${at} ms`;
    let pulled = 0;
    hand = null;
    const q = await fight({ foes: [[foe, 190], [designs.duck, 330]], seed: at, cut: { at, does, then }, each: () => { if (hand?.o.held) pulled = Math.max(pulled, Math.hypot(hand.o.x - hand.x, hand.o.y - hand.y)); } });
    assert.equal(q.stood, 0, `${what}: no giant stands there without its builder`);
    assert.equal(pulled, 0, `${what}: whoever is in a hand stays there`);
    clean(q, what);
  }
});

test('the window it all stands on goes away: the cushions still come down on whoever it was for', async () => {
  for (const foe of [designs.clawd, skins.keeper]) for (const at of [300, 900, 1500, 2300, 3100, 3700, 4600]) {
    const q = await fight({ on: 'w', at: 200, foes: [[foe, 280, 'w'], [designs.duck, 440]], h: 330, windows: [{ id: 'w', x1: 60, x2: 420, rise: 60 }], cut: { at, does: ({ stage }) => stage.wins.splice(0) } }), what = `${foe.id}, gone after ${at} ms`;
    once(q, what); clean(q, what);
  }
});

test('the window it all stands on is made narrower during the chase: its opponent stays on it', async () => {
  for (const foe of [designs.clawd, designs.duck]) for (const at of [1200, 1500, 1800]) {
    const q = await fight({ on: 'w', at: 120, foes: [[foe, 190, 'w'], [designs.zeus, 440]], h: 330, windows: [{ id: 'w', x1: 60, x2: 420, rise: 60 }], cut: { at, does: ({ stage, others: [o] }) => { stage.wins[0].x2 = o.x / 4 + 14; } } }), what = `${foe.id}, after ${at} ms`;
    once(q, what); clean(q, what);
  }
});

test('where there is room for it, and where not', () => {
  const at = (w, h, s, x, y, foe = designs.clawd, windows = []) => { const stage = makeStage({ s, w: w / s, h: h / s, windows }), me = stage.add(skins.gardener, 'floor', x * w / s); return [stage, me, stage.add(foe, 'floor', y * w / s)]; };
  for (const [w, h, s, u] of [[1920, 1080, 5, 5], [1440, 900, 4, 4], [760, 480, 4, 3], [760, 480, 5, 3], [1920, 400, 4, 2], [1920, 300, 4, null], [300, 900, 4, null]]) {
    const [stage, me, foe] = at(w, h, s, 0.3, 0.6);
    try {
      const room = roomFor(me, foe);
      assert.equal(room?.u ?? null, u, `${w} by ${h}, size ${s}`);
      assert.equal(!barred({ fighters: [me, foe] }, { me }), !!u);
      if (room) assert.ok(room.u >= s * 0.5 && room.u <= s);
    } finally { stage.done(); }
  }
  // Nothing over it: under a window that hangs low there is none.
  const stage = makeStage({ s: 4, w: 480, h: 270, windows: [{ id: 'w', x1: 0, x2: 480, rise: 90, foot: 0 }] });
  try {
    const me = stage.add(skins.gardener, 'floor', 150), foe = stage.add(designs.clawd, 'floor', 240);
    assert.equal(roomFor(me, foe)?.ledge === FLOOR, false, 'not behind a window');
  } finally { stage.done(); }
});

test('no room anywhere, on a ledge narrower than a giant: a small one on the floor', async () => {
  for (const [at, x] of [[104, 116], [118, 106], [40, 111]]) {
    const q = await fight({ s: 2, w: 300, h: 160, on: at === 40 ? 'floor' : 'a', at, foes: [[designs.duck, x, 'a']], windows: [{ id: 'a', x1: 100, x2: 122, rise: 50 }] }), what = `from ${at} at ${x}`;
    once(q, what); clean(q, what);
    assert.equal(q.others[0].anchor.ledge, FLOOR, `${what}: struck on the floor`);
  }
});

test('where somebody else stands no giant is built, and nobody is chased into them', () => {
  const half = o => o.shapes.normal.bw / 2 * 4;
  for (const two of [false, true]) for (const side of [1, -1]) for (const gap of [24, 50, 100]) {
    const stage = makeStage({ s: 4, w: 480, h: 270 }), what = `${two ? 'two giants' : 'one'}, ${gap} from ${side > 0 ? 'the left' : 'the right'}`;
    try {
      const x = 240 - side * gap / 2, me = stage.add(skins.gardener, 'floor', x), foe = stage.add(two ? skins.keeper : designs.clawd, 'floor', x + side * gap);
      const others = [stage.add(designs.duck, 'floor', x - side * 46), stage.add(designs.zeus, 'floor', x + side * (gap + 44))];
      const room = (two ? roomForTwo : roomFor)(me, foe), at = two ? room.dx : [room.dx, room.mark], left = room.ledge.geom().x1;
      for (const o of others) [me, foe].forEach((who, i) => assert.ok(Math.abs(left + at[i] - o.x) > half(who) + half(o), `${what}: ${i ? 'the other one' : 'it'} at ${Math.round(at[i] / 4)}, ${o.design.id} at ${Math.round(o.x / 4)}`));
      if (!two) for (const o of others) assert.ok((o.x - foe.x) * (o.x - left - room.mark) > 0, `${what}: ${o.design.id} is not on its way`);
    } finally { stage.done(); }
  }
});

// Many duels of these two (each as the duel asks: fights.js), at other places each time.
function duels(me, foe, each) {
  const x = [me.x, foe.x];
  for (let k = 0; k < 400; k++) { me.x = x[0] + k % 71; foe.x = x[1] + k % 97; each({ fighters: k % 2 ? [me, foe] : [foe, me] }); }
}

test('two skins: whose giant wins is drawn evenly before it begins, and only that one lets them loose', () => {
  const stage = makeStage({ s: 4, w: 480, h: 270 });
  try {
    const me = stage.add(skins.gardener, 'floor', 180), foe = stage.add(skins.keeper, 'floor', 250);
    assert.ok(roomForTwo(me, foe));
    let mine = 0, first = 0;
    duels(me, foe, D => {
      const no = barred(D, { me });
      if (!no) mine++;
      if (no === (D.fighters[0] !== me)) first++;
      for (let k = 0; k < 2; k++) assert.deepEqual([barred(D, { me }), barred(D, { me: foe })], [no, !no], 'the same whoever asks, and whenever');
      assert.deepEqual([barred({ ...D, alone: true }, { me, stands: true }), barred({ ...D, alone: true }, { me: foe, stands: false })], [false, true], 'shown by itself: whoever was asked');
    });
    assert.ok(mine > 150 && mine < 250, `${mine} of 400`);
    assert.ok(first > 150 && first < 250, `${first} of 400 for the one that began`);
  } finally { stage.done(); }
  // Without room for two, whoever began has a giant if there is room for that.
  const small = makeStage({ s: 4, w: 190, h: 100 });
  try {
    const me = small.add(skins.gardener, 'floor', 60), foe = small.add(skins.keeper, 'floor', 130);
    if (!roomForTwo(me, foe)) for (const one of [me, foe]) assert.equal(barred({ fighters: [me, foe] }, { me: one }), !roomFor(one, one === me ? foe : me));
  } finally { small.done(); }
});
